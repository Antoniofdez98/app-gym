import { useState } from 'react';
import { View } from 'react-native';

import { Trash } from '@/components/icons';
import { Toggles } from '@/components/toggles';
import { Button, Choice, Columns, confirm, Disclosure, ErrorNotice, Field, IconButton, List, QueryState, Row, Screen, styles, toast, Txt, useWide } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { money, parseInteger, parseNumber, planClasses } from '@/lib/format';
import { api, useAction, useClassTypes, usePlanIncludes, usePlans } from '@/lib/queries';
import type { Tables } from '@/lib/database.types';

export default function Plans() {
  const plans = usePlans();
  const archive = useAction(api.archivePlan);
  const includes = usePlanIncludes();
  return (
    <Screen sub title="Tarifas" columns onRefresh={plans.refetch}>
      <Columns
        main={(
          <>
            <QueryState query={plans} empty="Todavía no hay tarifas. Crea la primera." />
            <ErrorNotice error={archive.error} />
            {!!plans.data?.length && (
              <List>
                {plans.data.map((p) => (
                  <Row key={p.id} title={p.name}
                    detail={[planClasses(p), p.calendar_month && 'mes natural'].filter(Boolean).join(', ') + (includes(p.class_type_ids) ? `. ${includes(p.class_type_ids)}` : '')}
                    right={(
                      <>
                        <Txt variant="title" accessibilityRole="text">{money(p.price_cents)}</Txt>
                        <IconButton icon={Trash} tone="muted" label={`Retirar ${p.name}`} onPress={() => confirm(`¿Retirar «${p.name}»?`,
                          'Ya no se podrá asignar. Quien la tenga contratada la conserva.', 'Retirar', () => archive.mutate(p.id))} />
                      </>
                    )} />
                ))}
              </List>
            )}
          </>
        )}
        aside={plans.data && (
          <>
            <NewPlan key={plans.data.length} first={plans.data.length === 0} />
            <PlanClasses plans={plans.data} />
          </>
        )} />
    </Screen>
  );
}

/** El importe se guarda en céntimos, en un entero de 32 bits. */
const MAX_EUROS = 100_000;

type Limit = 'month' | 'week' | 'none';

/** Con qué actividades se puede usar una tarifa: con todas (`null`) o solo con las marcadas. */
function ClassesField({ value, onChange }: { value: string[] | null; onChange: (value: string[] | null) => void }) {
  const types = useClassTypes().data ?? [];
  if (types.length < 2 && !value) return null;
  return (
    <>
      <Choice label="Actividades" value={value === null} onChange={(all) => onChange(all ? null : types.map((t) => t.id))}
        options={[{ value: true, label: 'Todas' }, { value: false, label: 'Solo algunas' }]} />
      {value && (
        <Toggles label="Incluye" hint="Quita, por ejemplo, el open box si esta tarifa no lo lleva."
          options={types.map((t) => ({ value: t.id, label: t.name }))} value={value} onChange={onChange} />
      )}
    </>
  );
}

/** Cambiar las actividades de una tarifa ya creada, por ejemplo al añadir una al horario. */
function PlanClasses({ plans }: { plans: Tables<'plans'>[] }) {
  const types = useClassTypes();
  const [id, setId] = useState<string | null>(null);
  const [classes, setClasses] = useState<string[] | null>(null);
  const update = useAction(api.updatePlanClasses);
  if (!plans.length || (types.data?.length ?? 0) < 2) return null;
  return (
    <Disclosure title="Cambiar qué incluye" detail="Las actividades de cada tarifa">
      <Choice label="Tarifa" value={id} options={plans.map((p) => ({ value: p.id as string | null, label: p.name }))}
        onChange={(value) => { setId(value); setClasses(plans.find((p) => p.id === value)!.class_type_ids); }} />
      {id && <ClassesField value={classes} onChange={setClasses} />}
      <Txt variant="small" tone="muted">Vale también para quien ya la tiene. Las reservas hechas no se tocan.</Txt>
      <ErrorNotice error={update.error} />
      <Button kind="secondary" title="Guardar actividades" busy={update.isPending}
        needs={{ 'elegir la tarifa': !!id, 'alguna actividad': classes?.length !== 0 }}
        onPress={() => update.mutate({ id: id!, class_type_ids: classes }, { onSuccess: () => toast('Actividades guardadas') })} />
    </Disclosure>
  );
}

function NewPlan({ first }: { first: boolean }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'monthly' | 'pack'>('monthly');
  const [price, setPrice] = useState('');
  const [limit, setLimit] = useState<Limit>('month');
  const [classes, setClasses] = useState('');
  const [calendar, setCalendar] = useState(true);
  const [types, setTypes] = useState<string[] | null>(null);
  const [credits, setCredits] = useState('10');
  const [days, setDays] = useState('90');
  const gym = useGym();
  const wide = useWide();
  const add = useAction(api.addPlan);

  const euros = parseNumber(price);
  const count = limit === 'none' ? null : parseInteger(classes);
  const pack = { credits: parseInteger(credits), valid_days: parseInteger(days) };
  const tooMuch = euros !== null && euros > MAX_EUROS;

  return (
    <Disclosure title="Nueva tarifa" detail="Mensualidad o bono de clases" startOpen={first || wide}>
        <Field label="Nombre" value={name} onChangeText={setName} maxLength={60} placeholder="12 clases al mes" />
        <Choice label="Tipo" value={kind} onChange={setKind}
          options={[{ value: 'monthly', label: 'Mensual' }, { value: 'pack', label: 'Bono de clases' }]} />
        <Field label="Precio (€)" value={price} onChangeText={setPrice} inputMode="decimal"
          error={tooMuch ? 'Ese precio es demasiado alto.' : !!price.trim() && euros === null && 'Escribe solo el número, por ejemplo 59,90'} />
        {kind === 'monthly' ? (
          <>
            <Choice label="Cuántas clases" value={limit} onChange={setLimit}
              options={[{ value: 'month', label: 'Al mes' }, { value: 'week', label: 'Por semana' }, { value: 'none', label: 'Ilimitadas' }]} />
            {limit !== 'none' && (
              <Field label={limit === 'month' ? 'Clases al mes' : 'Clases por semana'} value={classes} onChangeText={setClasses} inputMode="numeric"
                hint={limit === 'month' ? 'Las que no se usen no pasan al mes siguiente.' : undefined} />
            )}
            <Choice label="Qué mes" value={calendar} onChange={setCalendar}
              options={[{ value: true, label: 'Mes natural' }, { value: false, label: 'Desde el día que empieza' }]} />
            <Txt variant="small" tone="muted">
              {`${calendar ? 'Acaba el último día del mes, empiece cuando empiece.' : 'Del 15 al 14, por ejemplo.'}${gym.online_payments ? ' Si se contrata en la app, el mes cuenta desde el día en que se cobra.' : ''}`}
            </Txt>
          </>
        ) : (
          <View style={styles.fields}>
            <Field label="Clases" value={credits} onChangeText={setCredits} inputMode="numeric" />
            <Field label="Caduca (días)" value={days} onChangeText={setDays} inputMode="numeric" />
          </View>
        )}
        <ClassesField value={types} onChange={setTypes} />
        <ErrorNotice error={add.error} />
        <Button title="Crear tarifa" busy={add.isPending}
          needs={{
            'el nombre': !!name.trim(), 'el precio': euros !== null && !tooMuch,
            'alguna actividad': types?.length !== 0,
            ...(kind === 'monthly' ? { 'cuántas clases': limit === 'none' || !!count }
              : { 'las clases del bono': !!pack.credits, 'los días de caducidad': !!pack.valid_days }),
          }}
          onPress={() => add.mutate({
          gym_id: gym.id, name: name.trim(), kind, price_cents: Math.round(euros! * 100),
          class_type_ids: types,
          ...(kind === 'pack' ? pack : { calendar_month: calendar, [limit === 'month' ? 'credits' : 'weekly_limit']: count }),
        }, { onSuccess: () => toast('Tarifa creada') })} />
    </Disclosure>
  );
}
