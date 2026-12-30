import { FunctionsHttpError } from '@supabase/supabase-js';
import {
  keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient, type QueryKey,
} from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import type { Absence } from './absences';
import { useAuth, useGym } from './auth';
import type { ReportKind, Reason } from './content-reports';
import type { Consistency } from './consistency';
import type { Database, Enums, Tables, TablesInsert } from './database.types';
import { addDays, listText, plural, today, type Day } from './format';
import type { PlanOptions, PlanSession } from './planner/generate';
import type { PlatformStatus, RoadmapItem } from './platform';
import { supabase } from './supabase';

type Functions = Database['public']['Functions'];
type Returned<F extends keyof Functions> = Functions[F]['Returns'] extends (infer Row)[] ? Row : never;

// Los tipos generados no saben qué columnas de una función pueden ser null.
export type GymSession = Omit<
  Returned<'get_sessions'>,
  'coach_id' | 'coach_name' | 'my_booking_id' | 'my_status' | 'my_position' | 'opens_day' | 'opens_time'
> & {
  coach_id: string | null;
  coach_name: string | null;
  my_booking_id: string | null;
  my_status: Enums<'booking_status'> | null;
  my_position: number | null;
  /** Cuándo se abren sus reservas; `null` si ya están abiertas. */
  opens_day: Day | null;
  opens_time: string | null;
};
export type Membership = Omit<Returned<'get_memberships'>, 'weekly_limit' | 'credits' | 'paid_with' | 'subscription_id' | 'online_status' | 'class_names'> & {
  weekly_limit: number | null;
  /** Clases que trae: las de un bono o las del mes. */
  credits: number | null;
  /** Actividades que incluye; `null`, todas. */
  class_names: string[] | null;
  /** Cómo pagó, si se sabe: `cash`, `terminal`, `transfer` u `online`. */
  paid_with: string | null;
  subscription_id: string | null;
  /** El estado de su último cobro por la app. */
  online_status: string | null;
};

/** Lo que paga un socio en el box, fuera de la app. */
export type PaidWith = 'cash' | 'terminal' | 'transfer';

async function getSessions(args: Functions['get_sessions']['Args']) {
  const { data } = await supabase.rpc('get_sessions', args).throwOnError();
  return data as GymSession[];
}

/** Las clases de una semana, de lunes a domingo. */
export const useWeekSessions = (monday: Day) => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['sessions', gym, 'week', monday],
    queryFn: () => getSessions({ p_gym: gym, p_from: monday, p_to: addDays(monday, 6) }),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });
};

export const useSession = (id: string) => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['sessions', gym, 'one', id],
    queryFn: async () => (await getSessions({ p_gym: gym, p_id: id }))[0] ?? null,
    refetchInterval: 30_000,
  });
};

/**
 * Para las consultas que llevan el día en la clave: mientras llega la de hoy vale la última que hubiera, que es la
 * de ayer guardada en el dispositivo y casi siempre dice lo mismo.
 */
const lastKnown = <Data,>(queryClient: QueryClient, prefix: QueryKey) => (previous: Data | undefined) =>
  previous ?? queryClient.getQueriesData<Data>({ queryKey: prefix }).filter(([, data]) => data !== undefined).at(-1)?.[1];

export const useMySessions = (from: Day) => {
  const gym = useGym().id;
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ['sessions', gym, 'mine', from],
    queryFn: () => getSessions({ p_gym: gym, p_mine: true, p_from: from }),
    placeholderData: lastKnown<GymSession[]>(queryClient, ['sessions', gym, 'mine']),
  });
};

export const useAttendees = (session: string) =>
  useQuery({
    queryKey: ['sessions', 'attendees', session],
    queryFn: async () => (await supabase.rpc('get_attendees', { p_session: session }).throwOnError()).data,
  });

export const useRoster = (session: string, enabled: boolean) =>
  useQuery({
    queryKey: ['sessions', 'roster', session],
    enabled,
    queryFn: async () => (await supabase.rpc('get_roster', { p_session: session }).throwOnError()).data,
  });

/** El logo solo se vuelve a descargar si cambia: `static` lo salva de las recargas que hace cada acción. */
export const useGymLogo = (gym: Pick<Tables<'gyms'>, 'id' | 'logo_at'> | null | undefined) =>
  useQuery({
    queryKey: ['gym-logo', gym?.id, gym?.logo_at],
    enabled: !!gym?.logo_at,
    staleTime: 'static',
    gcTime: Infinity,
    queryFn: async () =>
      (await supabase.from('gym_logos').select('image').eq('gym_id', gym!.id).maybeSingle().throwOnError()).data?.image ?? null,
  });

let photoBatch: { ids: Set<string>; images: Promise<Map<string, string>> } | null = null;

/** Una lista pide muchas fotos a la vez: las que coinciden van en la misma consulta. */
async function loadPhoto(id: string) {
  // El servidor da 100 como mucho.
  if (!photoBatch || photoBatch.ids.size >= 100) {
    const ids = new Set<string>();
    const batch = {
      ids,
      images: new Promise((resolve) => { setTimeout(resolve, 10); }).then(async () => {
        if (photoBatch === batch) photoBatch = null;
        const { data } = await supabase.rpc('get_photos', { p_ids: [...ids] }).throwOnError();
        return new Map(data.map((photo) => [photo.id, photo.image]));
      }),
    };
    photoBatch = batch;
  }
  photoBatch.ids.add(id);
  return (await photoBatch.images).get(id) ?? null;
}

/** La foto de una persona. Si la cambia, cambia su `id`: cada una se descarga una sola vez. */
export const usePhoto = (id: string | null | undefined) =>
  useQuery({
    queryKey: ['photo', id],
    enabled: !!id,
    staleTime: 'static',
    gcTime: 60 * 60_000,
    queryFn: () => loadPhoto(id!),
  }).data;

/** Nombre, color y logo de un gimnasio para quien tiene su código pero todavía no su ficha. */
export const useGymByCode = (code: string | undefined) =>
  useQuery({
    queryKey: ['gym-brand', code],
    enabled: !!code,
    staleTime: 'static',
    queryFn: async () => (await supabase.rpc('gym_brand', { p_code: code! }).throwOnError()).data[0] ?? null,
  });

export const useMemberships = (profile: string) =>
  useQuery({
    queryKey: ['memberships', profile],
    queryFn: async () =>
      (await supabase.rpc('get_memberships', { p_profile: profile }).throwOnError()).data as Membership[],
  });

export const useWods = (day: Day) => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['wods', gym, 'day', day],
    queryFn: async () =>
      (
        await supabase
          .from('wods')
          .select('*, class_types (name), wod_results (score, extra_reps, rx)')
          .eq('gym_id', gym)
          .eq('day', day)
          .order('title')
          .throwOnError()
      ).data,
  });
};

export const useWod = (id: string | undefined) =>
  useQuery({
    queryKey: ['wods', 'one', id],
    enabled: !!id,
    queryFn: async () =>
      (
        await supabase
          .from('wods')
          .select('*, class_types (name), wod_results (score, extra_reps, rx, notes)')
          .eq('id', id!)
          .maybeSingle()
          .throwOnError()
      ).data,
  });

export const useRanking = (wod: string) =>
  useQuery({
    queryKey: ['wods', 'ranking', wod],
    queryFn: async () => (await supabase.rpc('get_ranking', { p_wod: wod }).throwOnError()).data,
  });

export type WorkoutPlan = Omit<Tables<'workout_plans'>, 'options' | 'sessions'> & { options: PlanOptions; sessions: PlanSession[] };

export const useWorkoutPlans = () => {
  const profile = useAuth().profile!.id;
  return useQuery({
    queryKey: ['workout_plans', profile],
    queryFn: async () =>
      (
        await supabase
          .from('workout_plans')
          .select()
          .eq('profile_id', profile)
          .order('created_at', { ascending: false })
          .throwOnError()
      ).data as unknown as WorkoutPlan[],
  });
};

export const useWorkoutPlan = (id: string | undefined) =>
  useQuery({
    queryKey: ['workout_plans', 'one', id],
    enabled: !!id,
    queryFn: async () =>
      (await supabase.from('workout_plans').select().eq('id', id!).maybeSingle().throwOnError()).data as unknown as WorkoutPlan | null,
  });

export const useClassTypes = () => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['class_types', gym],
    queryFn: async () =>
      (await supabase.from('class_types').select().eq('gym_id', gym).eq('active', true).order('name').throwOnError()).data,
  });
};

export const useTemplates = () => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['templates', gym],
    queryFn: async () =>
      (
        await supabase
          .from('class_templates')
          .select('*, class_types (name, color), profiles (full_name)')
          .eq('gym_id', gym)
          .eq('active', true)
          .order('weekday')
          .order('start_time')
          .throwOnError()
      ).data,
  });
};

export const usePlans = () => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['plans', gym],
    queryFn: async () =>
      (await supabase.from('plans').select().eq('gym_id', gym).eq('active', true).order('price_cents').throwOnError()).data,
  });
};

/** «Incluye WOD y Open Box», «No incluye ninguna actividad en marcha» si las suyas se han retirado, o nada si una tarifa vale para todas las actividades. */
export function usePlanIncludes() {
  const types = useClassTypes().data;
  return (ids: string[] | null) => {
    if (!ids || !types) return null;
    const names = types.filter((t) => ids.includes(t.id)).map((t) => t.name);
    return names.length ? `Incluye ${listText(names)}` : 'No incluye ninguna actividad en marcha';
  };
}

export const useGyms = () =>
  useQuery({
    queryKey: ['gyms'],
    queryFn: async () => (await supabase.rpc('list_gyms').throwOnError()).data,
  });

/** Lo que llega del formulario de la página de venta. Solo lo lee quien lleva la plataforma. */
export const useContactRequests = (enabled = true) =>
  useQuery({
    queryKey: ['contact_requests'],
    enabled,
    queryFn: async () =>
      (await supabase.from('contact_requests').select().order('created_at', { ascending: false }).limit(200).throwOnError()).data,
  });

/** Lo denunciado de los centros o de quien los administra. Solo lo lee quien lleva la plataforma. */
export const usePlatformReports = (enabled = true) =>
  useQuery({
    queryKey: ['content_reports', 'platform'],
    enabled,
    queryFn: async () => (await supabase.rpc('get_platform_reports').throwOnError()).data,
  });

/** «1 denuncia por revisar y 2 solicitudes sin responder», o nada si no hay o no se lleva la plataforma. */
export const useWaitingRequests = (isPlatformAdmin: boolean) => {
  const reports = usePlatformReports(isPlatformAdmin).data?.length;
  const waiting = useContactRequests(isPlatformAdmin).data?.filter((r) => !r.answered_at).length;
  return listText([
    reports ? plural(reports, 'denuncia por revisar', 'denuncias por revisar') : '',
    waiting ? plural(waiting, 'solicitud sin responder', 'solicitudes sin responder') : '',
  ].filter(Boolean)) || undefined;
};

/** null si el enlace no existe, ya se usó o ha caducado. */
export const useInvite = (token: string, userId?: string) =>
  useQuery({
    queryKey: ['invite', token, userId],
    queryFn: async () => (await supabase.rpc('get_invite', { p_token: token }).throwOnError()).data[0] ?? null,
  });

/** Las invitaciones que esperan a la persona que ha entrado, aunque no haya abierto el enlace. */
export const useMyInvites = () => {
  const user = useAuth().session?.user.id;
  return useQuery({
    queryKey: ['my_invites', user],
    enabled: !!user,
    queryFn: async () => (await supabase.rpc('my_invites').throwOnError()).data,
  });
};

/** Personas invitadas por su correo que aún no han entrado. */
export const useMemberInvites = () => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['member_invites', gym],
    queryFn: async () =>
      (await supabase.from('member_invites').select('id, email, expires_at, plan_id, plans (name)').eq('gym_id', gym).order('created_at', { ascending: false }).throwOnError()).data,
  });
};

/** Cobros de cuentas ya borradas, sin datos de la persona. */
export const usePastPayments = () => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['past_payments', gym],
    queryFn: async () =>
      (await supabase.from('past_payments').select().eq('gym_id', gym).order('starts_on', { ascending: false }).throwOnError()).data,
  });
};

/** Cómo va la app, y lo que ha tardado el servidor en contestar. */
export const usePlatformStatus = () =>
  useQuery({
    queryKey: ['platform_status'],
    refetchInterval: 60_000,
    queryFn: async () => {
      const start = Date.now();
      const { data } = await supabase.rpc('platform_status').throwOnError();
      return { status: data as unknown as PlatformStatus, ms: Date.now() - start };
    },
  });

export type GymUsage = Omit<Returned<'platform_usage'>, 'last_activity'> & { last_activity: string | null };

export const usePlatformUsage = () =>
  useQuery({
    queryKey: ['platform_usage'],
    refetchInterval: 60_000,
    queryFn: async () => (await supabase.rpc('platform_usage').throwOnError()).data as GymUsage[],
  });

export const usePlatformDocs = () =>
  useQuery({
    queryKey: ['platform_docs'],
    queryFn: async () =>
      (await supabase.from('platform_docs').select('slug, section, title, description, updated_at').order('position').throwOnError()).data,
  });

export const useRoadmap = () =>
  useQuery({
    queryKey: ['platform_roadmap'],
    queryFn: async () => (await supabase.from('platform_roadmap').select().order('position').throwOnError()).data as RoadmapItem[],
  });

/** null si no existe. */
export const usePlatformDoc = (slug: string) =>
  useQuery({
    queryKey: ['platform_docs', slug],
    staleTime: 5 * 60_000, // pesan bastante: llevan las imágenes dentro
    queryFn: async () =>
      (await supabase.from('platform_docs').select('title, html, updated_at').eq('slug', slug).maybeSingle().throwOnError()).data,
  });

export type GymRow = NonNullable<ReturnType<typeof useGyms>['data']>[number];

export type MemberFilter = 'active' | 'pending' | 'none' | 'blocked';
export type MemberRow = Omit<Returned<'search_members'>, 'email' | 'phone' | 'plan_name' | 'plan_ends_on' | 'photo'> & {
  photo: string | null;
  email: string | null;
  phone: string | null;
  plan_name: string | null;
  plan_ends_on: Day | null;
};

/** Socios por páginas. El correo, el teléfono y la tarifa solo llegan a quien administra. */
export const useMembers = (filter: MemberFilter, search: string, enabled = true) => {
  const gym = useGym().id;
  const text = useDebounced(search.trim());
  return useInfiniteQuery({
    queryKey: ['members', gym, filter, text],
    enabled,
    placeholderData: keepPreviousData,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) =>
      (await supabase.rpc('search_members', { p_gym: gym, p_filter: filter, p_search: text, p_offset: pageParam }).throwOnError())
        .data as MemberRow[],
    getNextPageParam: (last, pages) => {
      const loaded = pages.flat().length;
      return last.length && loaded < last[0].total ? loaded : undefined;
    },
    select: (data) => data.pages.flat(),
  });
};

/** Los socios activos del centro, sin contar a su equipo: el número del que depende lo que paga. */
export const useMemberCount = () => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['members', gym, 'count'],
    queryFn: async () => (await supabase.rpc('count_members', { p_gym: gym }).throwOnError()).data,
  });
};

export const useMember = (id: string) => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['members', gym, 'one', id],
    queryFn: async () =>
      (await supabase.from('profiles').select().eq('gym_id', gym).eq('id', id).maybeSingle().throwOnError()).data,
  });
};

const pendingTasks = (gym: string) => ({
  queryKey: ['members', gym, 'tasks'],
  queryFn: async () => (await supabase.rpc('get_pending_tasks', { p_gym: gym }).throwOnError()).data,
});

export const usePendingTasks = () => useQuery(pendingTasks(useGym().id));

const absences = (gym: string) => ({
  queryKey: ['members', gym, 'absences'],
  queryFn: async () => (await supabase.rpc('get_absences', { p_gym: gym }).throwOnError()).data as Absence[],
});

const reports = (gym: string) => ({
  queryKey: ['content_reports', gym],
  queryFn: async () => (await supabase.rpc('get_reports', { p_gym: gym }).throwOnError()).data as ContentReport[],
});

export type ContentReport = Omit<Returned<'get_reports'>, 'photo'> & { photo: string | null };

/** Los socios denunciados que la administración aún no ha revisado. */
export const useReports = () => useQuery(reports(useGym().id));

/** Quien deja de venir y a quien ya se ha contactado. */
export const useAbsences = () => useQuery(absences(useGym().id));

/**
 * Lo que pinta «Por atender» en Gestión, pedido una vez cuando la primera pantalla ya tiene lo suyo. Quien administra
 * casi siempre pasa por allí, y así la encuentra hecha en vez de verla llegar y moverse.
 */
export const useManageAhead = (enabled: boolean) => {
  const gym = useGym().id;
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    queryClient.prefetchQuery(pendingTasks(gym));
    queryClient.prefetchQuery(absences(gym));
    queryClient.prefetchQuery(reports(gym));
  }, [enabled, gym, queryClient]);
};

export const useAttendance = (profile: string) =>
  useQuery({
    queryKey: ['attendance', profile],
    queryFn: async () =>
      (await supabase.rpc('get_attendance', { p_profile: profile }).throwOnError()).data[0] as { last_visit: Day | null; last_30_days: number },
  });

/** A quién se puede renovar la mensualidad de una vez. */
export const useRenewals = () => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['members', gym, 'renewals'],
    queryFn: async () => (await supabase.rpc('get_renewals', { p_gym: gym }).throwOnError()).data,
  });
};

/** Los avisos del gimnasio que siguen a la vista, del más nuevo al más antiguo. */
export const useAnnouncements = () => {
  const { id: gym, timezone } = useGym();
  const day = today(timezone);
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ['announcements', gym, day],
    placeholderData: lastKnown<Tables<'announcements'>[]>(queryClient, ['announcements', gym]),
    queryFn: async () =>
      (
        await supabase
          .from('announcements')
          .select()
          .eq('gym_id', gym)
          .gte('visible_until', day)
          .order('created_at', { ascending: false })
          .throwOnError()
      ).data,
  });
};

/** Todas las marcas de esta persona, de la más nueva a la más antigua. */
export const useRecords = () => {
  const profile = useAuth().profile!.id;
  return useQuery({
    queryKey: ['personal_records', profile],
    queryFn: async () =>
      (
        await supabase
          .from('personal_records')
          .select()
          .eq('profile_id', profile)
          .order('day', { ascending: false })
          .order('created_at', { ascending: false })
          .throwOnError()
      ).data,
  });
};

export const useConsistency = () => {
  const profile = useAuth().profile!.id;
  return useQuery({
    queryKey: ['sessions', 'consistency', profile],
    queryFn: async () =>
      ((await supabase.rpc('get_consistency', { p_profile: profile }).throwOnError()).data[0] ?? null) as Consistency | null,
  });
};

export const useCoaches = () => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['members', gym, 'coaches'],
    queryFn: async () => (await supabase.rpc('list_coaches', { p_gym: gym }).throwOnError()).data,
  });
};

/** Importados de otra aplicación que aún no se han registrado. */
export const useWaitingMembers = () => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['member_imports', gym],
    queryFn: async () =>
      (await supabase.from('member_imports').select('id, full_name, email, ends_on, plans (name)').eq('gym_id', gym).order('full_name').throwOnError()).data,
  });
};

/** Los últimos cambios en quién administra el gimnasio. */
export const useAdminLog = () => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['admin_log', gym],
    queryFn: async () =>
      (await supabase.from('admin_log').select().eq('gym_id', gym).order('id', { ascending: false }).limit(20).throwOnError()).data,
  });
};

/** El contrato de datos que le toca aceptar al centro, o null: aún no se pide, o ya lo tiene. `required`: sin él no se añaden socios. */
export const useContractToAccept = () => {
  const gym = useGym().id;
  const { isAdmin } = useAuth();
  return useQuery({
    queryKey: ['contract', gym, 'pending'],
    enabled: isAdmin,
    queryFn: async () => (await supabase.rpc('contract_to_accept', { p_gym: gym }).throwOnError()).data[0] ?? null,
  });
};

/** Los contratos que ha aceptado el centro, con su texto. El último, primero. */
export const useAcceptedContracts = () => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['contract', gym, 'accepted'],
    queryFn: async () =>
      (await supabase.from('contract_acceptances').select('*, data_contracts (body)').eq('gym_id', gym).order('accepted_at', { ascending: false }).throwOnError()).data,
  });
};

export const useContractText = (id: string | undefined) =>
  useQuery({
    queryKey: ['contract', 'text', id],
    enabled: !!id,
    queryFn: async () => (await supabase.from('data_contracts').select('body').eq('id', id!).maybeSingle().throwOnError()).data?.body ?? null,
  });

/** Para la plataforma: todos los textos (el borrador primero), quién ha aceptado y quién lo tiene firmado aparte. */
export const useContracts = () =>
  useQuery({
    queryKey: ['contract', 'platform'],
    queryFn: async () => {
      const [texts, accepted, waived] = await Promise.all([
        supabase.from('data_contracts').select().order('published_at', { ascending: false, nullsFirst: true }).throwOnError(),
        supabase.from('contract_acceptances').select().order('accepted_at', { ascending: false }).throwOnError(),
        supabase.rpc('waived_gyms').throwOnError(),
      ]);
      return { texts: texts.data, accepted: accepted.data, waived: waived.data };
    },
  });

/** El valor cuando lleva un momento sin cambiar, para no consultar en cada tecla. */
function useDebounced(value: string) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 250);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

/**
 * Una escritura que refresca todo: los datos son pocos y así nada queda desfasado.
 * Con `first` termina en cuanto llegan esas consultas (ninguna, si va vacío), y el resto se refresca
 * después sin hacer esperar: Android solo hace cinco peticiones a la vez. Sin él, espera a todo.
 */
export function useAction<Args = void, Result = unknown>(action: (args: Args) => Promise<Result>, { first, onDone }: {
  first?: QueryKey[];
  /** Con lo que contesta el servidor, antes de refrescar. */
  onDone?: (queryClient: QueryClient, result: Result, args: Args) => void | Promise<void>;
} = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: (result, args) => onDone?.(queryClient, result, args),
    onSettled: async () => {
      if (!first) return queryClient.invalidateQueries();
      await Promise.all(first.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      void queryClient.invalidateQueries({
        predicate: ({ queryKey }) => !first.some((key) => key.every((part, i) => queryKey[i] === part)),
      });
    },
  });
}

/** Cambia una clase en las listas y en su ficha, sin esperar a volver a pedirla. */
async function patchSession(queryClient: QueryClient, id: string, patch: (session: GymSession) => Partial<GymSession>) {
  // Una respuesta pedida antes del cambio lo desharía.
  await queryClient.cancelQueries({ queryKey: ['sessions'] });
  const apply = (session: GymSession) => (session.id === id ? { ...session, ...patch(session) } : session);
  queryClient.setQueriesData<GymSession[] | GymSession | null>({
    queryKey: ['sessions'],
    predicate: ({ queryKey }) => ['week', 'mine', 'one'].includes(queryKey[2] as string),
  }, (data) => (Array.isArray(data) ? data.map(apply) : data && apply(data)));
}

/** Reservar para uno mismo. La clase se pinta reservada con la respuesta del servidor; el resto llega después. */
export const useBook = () =>
  useAction((session: string) => api.book({ session }), {
    first: [],
    onDone: (queryClient, status, id) => patchSession(queryClient, id, (s) => (status === 'waitlisted'
      ? { my_status: status, my_position: s.waitlisted + 1, waitlisted: s.waitlisted + 1 }
      : { my_status: status, my_position: null, occupied: s.occupied + 1 })),
  });

/** Cancelar la reserva propia de una clase. */
export const useCancelBooking = () =>
  useAction((session: GymSession) => api.cancelBooking(session.my_booking_id!), {
    first: [],
    // Si hay lista de espera, la plaza pasa a otra persona: cuántas quedan lo dice el servidor al refrescar.
    onDone: (queryClient, status, { id, my_status }) => patchSession(queryClient, id, (s) => ({
      my_status: status,
      my_position: null,
      ...(my_status === 'waitlisted' ? { waitlisted: Math.max(0, s.waitlisted - 1) }
        : s.waitlisted ? {} : { occupied: Math.max(0, s.occupied - 1) }),
    })),
  });

/** Una invitación creada: el final del enlace, que no se puede volver a consultar, y por qué no se ha enviado su correo. */
export type NewInvite = { token: string; problem: unknown };

/** Manda la invitación por correo. Si no se puede, la invitación vale igual: queda el enlace. */
async function mailInvite(token: string): Promise<NewInvite> {
  const { error } = await supabase.functions.invoke('invite-email', { body: { token } }).catch((failed: unknown) => ({ error: failed }));
  if (!error) return { token, problem: null };
  const problem = error instanceof FunctionsHttpError ? await error.context.json().catch(() => error) : error;
  return { token, problem };
}

export type NewActivity = { gym_id: string; name: string; color: string };
/** Una actividad que ya está, o una nueva que se crea al usarla. */
export type Activity = { id: string } | NewActivity;

/** La actividad con ese nombre. Si no está, la crea; si se retiró, vuelve. */
async function activityId(activity: Activity) {
  if ('id' in activity) return activity.id;
  const all = (await supabase.from('class_types').select('id, name, active').eq('gym_id', activity.gym_id).throwOnError()).data;
  const same = all.find((t) => t.name.toLowerCase() === activity.name.toLowerCase());
  if (!same) return (await supabase.from('class_types').insert(activity).select('id').single().throwOnError()).data.id;
  if (!same.active) await supabase.from('class_types').update({ active: true }).eq('id', same.id).throwOnError();
  return same.id;
}

export const api = {
  book: async (p: { session: string; profile?: string }) =>
    (await supabase.rpc('book_class', { p_session: p.session, p_profile: p.profile }).throwOnError()).data,
  cancelBooking: async (id: string) =>
    (await supabase.rpc('cancel_booking', { p_booking: id }).throwOnError()).data,
  setAttendance: async (p: { booking: string; status: Enums<'booking_status'> }) =>
    supabase.rpc('set_attendance', { p_booking: p.booking, p_status: p.status }).throwOnError(),
  cancelSession: async (id: string) => supabase.rpc('cancel_session', { p_session: id }).throwOnError(),
  updateSession: async ({ id, ...values }: { id: string; capacity: number; coach_id: string | null }) =>
    supabase.from('class_sessions').update(values).eq('id', id).throwOnError(),
  createSession: async ({ activity, ...args }: { activity: Activity } & Omit<Functions['create_session']['Args'], 'p_class_type'>) =>
    (await supabase.rpc('create_session', { ...args, p_class_type: await activityId(activity) }).throwOnError()).data,
  addTemplates: async ({ activity, rows }: { activity: Activity; rows: Omit<TablesInsert<'class_templates'>, 'class_type_id'>[] }) => {
    const class_type_id = await activityId(activity);
    return supabase.from('class_templates').insert(rows.map((row) => ({ ...row, class_type_id }))).throwOnError();
  },
  removeTemplate: async (id: string) =>
    (await supabase.rpc('remove_template', { p_template: id }).throwOnError()).data,
  addClassTypes: async (rows: NewActivity[]) => {
    for (const row of rows) await activityId(row);
  },
  archiveClassType: async (id: string) =>
    supabase.from('class_types').update({ active: false }).eq('id', id).throwOnError(),
  addPlan: async (row: TablesInsert<'plans'>) => supabase.from('plans').insert(row).throwOnError(),
  /** Actividades que incluye; `null`, todas. Vale también para quien ya la tiene. */
  updatePlanClasses: async ({ id, class_type_ids }: { id: string; class_type_ids: string[] | null }) =>
    supabase.from('plans').update({ class_type_ids }).eq('id', id).throwOnError(),
  archivePlan: async (id: string) =>
    supabase.from('plans').update({ active: false }).eq('id', id).throwOnError(),
  assignMembership: async (args: Functions['assign_membership']['Args']) =>
    supabase.rpc('assign_membership', args).throwOnError(),
  /** Devuelve cuántas ha renovado. */
  renewMemberships: async (p: { gym: string; profiles: string[] }) =>
    (await supabase.rpc('renew_memberships', { p_gym: p.gym, p_profiles: p.profiles }).throwOnError()).data,
  postAnnouncement: async (p: { gym: string; title: string; body: string; until: Day }) =>
    supabase.rpc('post_announcement', { p_gym: p.gym, p_title: p.title, p_body: p.body, p_until: p.until }).throwOnError(),
  removeAnnouncement: async (id: string) => supabase.rpc('remove_announcement', { p_id: id }).throwOnError(),
  reportContent: async (p: { gym: string; kind: ReportKind; id: string | null; reason: Reason; details: string }) =>
    // Los tipos generados no saben que admite null.
    supabase.rpc('report_content', { p_gym: p.gym, p_kind: p.kind, p_target: p.id as string, p_reason: p.reason, p_details: p.details }).throwOnError(),
  acceptTerms: async () => supabase.rpc('accept_terms').throwOnError(),
  resolveReport: async (id: string) => supabase.rpc('resolve_report', { p_id: id }).throwOnError(),
  addRecord: async (row: TablesInsert<'personal_records'>) => supabase.from('personal_records').insert(row).throwOnError(),
  deleteRecord: async (id: string) => supabase.from('personal_records').delete().eq('id', id).throwOnError(),
  updateMembership: async ({ id, ...values }: { id: string; paid?: boolean; paid_with?: PaidWith; ends_on?: Day }) =>
    supabase.from('memberships').update(values).eq('id', id).throwOnError(),
  deleteMembership: async (id: string) => supabase.from('memberships').delete().eq('id', id).throwOnError(),
  updateMember: async (args: Functions['update_member']['Args']) =>
    supabase.rpc('update_member', args).throwOnError(),
  importMembers: async (p: { gym: string; rows: Omit<Tables<'member_imports'>, 'id' | 'gym_id' | 'created_at'>[] }) =>
    (await supabase.rpc('import_members', { p_gym: p.gym, p_rows: p.rows }).throwOnError()).data[0],
  /** Sin `id`, a todos. */
  removeWaiting: async ({ gym, id }: { gym: string; id?: string }) => {
    const all = supabase.from('member_imports').delete().eq('gym_id', gym);
    return (id ? all.eq('id', id) : all).throwOnError();
  },
  setFollowup: async (p: { profile: string; days?: number }) =>
    supabase.rpc('set_followup', { p_profile: p.profile, p_days: p.days }).throwOnError(),
  setAbsenceDays: async (p: { id: string; days: number }) =>
    supabase.from('gyms').update({ absence_days: p.days }).eq('id', p.id).throwOnError(),
  updateProfile: async ({ id, ...values }: { id: string; full_name: string; phone: string | null }) =>
    supabase.from('profiles').update(values).eq('id', id).throwOnError(),
  /** Sin `image`, la quita. */
  setPhoto: async (p: { profile: string; image: string | null }) =>
    // Los tipos generados no saben que admite null.
    supabase.rpc('set_photo', { p_profile: p.profile, p_image: p.image as string }).throwOnError(),
  setNotificationsOff: async (p: { id: string; off: string[] }) =>
    supabase.from('profiles').update({ notifications_off: p.off }).eq('id', p.id).throwOnError(),
  updateGym: async ({ id, ...values }: Pick<Tables<'gyms'>, 'id' | 'name' | 'timezone' | 'booking_open_days' | 'booking_open_weekday' | 'booking_open_time' | 'cancel_deadline_minutes' | 'kind'>) =>
    supabase.from('gyms').update(values).eq('id', id).throwOnError(),
  setGymBrand: async (p: { gym: string; color: string | null; logo: string | null; logoDark: boolean }) =>
    supabase.rpc('set_gym_brand', {
      // Los tipos generados no saben que estos dos admiten null.
      p_gym: p.gym, p_color: p.color as string, p_logo: p.logo as string, p_logo_dark: p.logoDark,
    }).throwOnError(),
  joinGym: async (code: string) => {
    const { data } = await supabase.rpc('join_gym', { p_code: code }).throwOnError();
    if (!data) throw { message: 'gym_not_found' };
    return data;
  },
  answerRequest: async (p: { id: string; answered: boolean }) =>
    supabase.from('contact_requests').update({ answered_at: p.answered ? new Date().toISOString() : null }).eq('id', p.id).throwOnError(),
  deleteRequest: async (id: string) => supabase.from('contact_requests').delete().eq('id', id).throwOnError(),
  createGym: async (args: Functions['create_gym']['Args']) => mailInvite((await supabase.rpc('create_gym', args).throwOnError()).data),
  addGymAdmin: async (args: Functions['add_gym_admin']['Args']) =>
    mailInvite((await supabase.rpc('add_gym_admin', args).throwOnError()).data),
  revokeInvite: async (args: Functions['revoke_gym_invite']['Args']) => supabase.rpc('revoke_gym_invite', args).throwOnError(),
  inviteMember: async (args: Functions['invite_member']['Args']) => mailInvite((await supabase.rpc('invite_member', args).throwOnError()).data),
  removeMemberInvite: async (id: string) => supabase.from('member_invites').delete().eq('id', id).throwOnError(),
  acceptInvite: async (token: string) => (await supabase.rpc('accept_invite', { p_token: token }).throwOnError()).data,
  acceptMyInvite: async (gym: string) => (await supabase.rpc('accept_my_invite', { p_gym: gym }).throwOnError()).data,
  acceptContract: async (args: Functions['accept_contract']['Args']) => supabase.rpc('accept_contract', args).throwOnError(),
  saveContractDraft: async (body: string) => supabase.rpc('save_contract_draft', { p_body: body }).throwOnError(),
  activateContract: async (id: string) => supabase.rpc('activate_contract', { p_contract: id }).throwOnError(),
  deactivateContract: async () => supabase.rpc('deactivate_contract').throwOnError(),
  setContractWaiver: async (p: { gym: string; waived: boolean }) =>
    supabase.rpc('set_contract_waiver', { p_gym: p.gym, p_waived: p.waived }).throwOnError(),
  clearError: async (id: string) => supabase.rpc('clear_error', { p_id: id }).throwOnError(),
  /** Un correo de prueba, por el mismo camino que los avisos de que algo falla. */
  testAlert: async () => supabase.rpc('test_alert').throwOnError(),
  setGymActive: async (args: Functions['set_gym_active']['Args']) => supabase.rpc('set_gym_active', args).throwOnError(),
  saveWod: async ({ id, ...row }: TablesInsert<'wods'>) =>
    id
      ? supabase.from('wods').update(row).eq('id', id).throwOnError()
      : supabase.from('wods').insert(row).throwOnError(),
  addWods: async (rows: TablesInsert<'wods'>[]) => supabase.from('wods').insert(rows).throwOnError(),
  deleteWod: async (id: string) => supabase.from('wods').delete().eq('id', id).throwOnError(),
  addWorkoutPlan: async (row: { profile_id: string; options: PlanOptions; sessions: PlanSession[] }) =>
    (await supabase.from('workout_plans').insert(row).select('id').single().throwOnError()).data.id,
  updateWorkoutPlan: async ({ id, sessions }: { id: string; sessions: PlanSession[] }) =>
    supabase.from('workout_plans').update({ sessions }).eq('id', id).throwOnError(),
  /** Guardado, no se borra solo al generar otros. */
  keepWorkoutPlan: async ({ id, saved }: { id: string; saved: boolean }) =>
    supabase.from('workout_plans').update({ saved }).eq('id', id).throwOnError(),
  deleteWorkoutPlan: async (id: string) => supabase.from('workout_plans').delete().eq('id', id).throwOnError(),
  saveResult: async (p: { wod: string; profile: string; exists: boolean; score: number; extra_reps: number; rx: boolean; notes: string | null }) => {
    const { wod, profile, exists, ...values } = p;
    // RLS limita la lectura y la escritura a los resultados propios.
    return exists
      ? supabase.from('wod_results').update(values).eq('wod_id', wod).throwOnError()
      : supabase.from('wod_results').insert({ wod_id: wod, profile_id: profile, ...values }).throwOnError();
  },
  deleteResult: async (wod: string) => supabase.from('wod_results').delete().eq('wod_id', wod).throwOnError(),
  deleteAccount: async () => supabase.rpc('delete_my_account').throwOnError(),
};
