import { setStringAsync } from 'expo-clipboard';
import { Link } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { NeedsContract } from '@/components/contract';
import { DateField } from '@/components/date-field';
import { Trash } from '@/components/icons';
import {
  Button, Card, Choice, Columns, confirm, Disclosure, ErrorNotice, Field, IconButton, List, Notice, QueryState, Row, Screen, Section, toast, Txt,
} from '@/components/ui';
import { useGym } from '@/lib/auth';
import { addDays, compactDate, plural, today, type Day } from '@/lib/format';
import {
  countPlans, FIELDS, guessMapping, readMembers, samePlan, toSheet, type FieldName, type ImportedMember, type Mapping, type Sheet, type Skipped,
} from '@/lib/import/members';
import { pickFile } from '@/lib/import/pick';
import { readFile, readText, type Table } from '@/lib/import/table';
import { api, useAction, usePlans, useWaitingMembers } from '@/lib/queries';
import { webUrl } from '@/lib/supabase';

/** Trae los socios de otra aplicación a partir de un archivo que saca el propio gimnasio. */
export default function Import() {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [done, setDone] = useState<Result | null>(null);
  const waiting = useWaitingMembers();
  return (
    <Screen sub title="Importar socios" columns onRefresh={waiting.refetch}>
      <Columns
        main={sheet
          ? <Review sheet={sheet} onCancel={() => setSheet(null)} onDone={(result) => { setDone(result); setSheet(null); }} />
          : (
            <>
              {done && <Done {...done} />}
              <NeedsContract><Source onRead={(table) => { setDone(null); setSheet(toSheet(table)); }} /></NeedsContract>
            </>
          )}
        aside={<Waiting />} />
    </Screen>
  );
}

type Result = { waiting: number; present: number; blocked: number };

function Done({ waiting, present, blocked }: Result) {
  return (
    <Notice tone="success">
      {[
        waiting > 0 && `${plural(waiting, 'persona entrará', 'personas entrarán')} en cuanto se ${waiting === 1 ? 'registre' : 'registren'} con su correo. Avísales desde esta pantalla.`,
        present > 0 && `${plural(present, 'ya estaba', 'ya estaban')} en la app: el alta queda aceptada y, si no había tarifa, se ha puesto la del archivo.`,
        blocked > 0 && `${plural(blocked, 'está bloqueada', 'están bloqueadas')} en tu centro y no se ha${blocked === 1 ? '' : 'n'} cambiado.`,
      ].filter(Boolean).join(' ')}
    </Notice>
  );
}

function Source({ onRead }: { onRead: (table: Table) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<unknown>(null);

  async function read(source: () => Promise<Table | null> | Table) {
    setError(null);
    try {
      const table = await source();
      if (table) onRead(table);
    } catch (reason) {
      setError(reason);
    }
  }

  return (
    <>
      <Card>
        <Txt>Trae a tus socios de WodBuster o de otro programa. Descarga allí la lista de socios en Excel o CSV y elígela aquí.</Txt>
        <Txt tone="muted">Hace falta el correo de cada persona. También se aprovechan el nombre, el teléfono, la tarifa, hasta cuándo está pagada y las clases que quedan. Podrás revisarlo todo antes de importar.</Txt>
        <ErrorNotice error={error} />
        <Button title="Elegir archivo" onPress={() => read(async () => {
          const bytes = await pickFile();
          return bytes && readFile(bytes);
        })} />
      </Card>
      <Disclosure title="Pegar la lista" detail="Si no puedes descargarla, cópiala de la pantalla">
        <Field label="Lista copiada, con los títulos de las columnas" value={text} onChangeText={setText} multiline autoCapitalize="none" autoCorrect={false} />
        <Button title="Revisar la lista" needs={{ 'pegar la lista': !!text.trim() }} onPress={() => read(() => readText(text))} />
      </Disclosure>
    </>
  );
}

const WHY: Record<Skipped['why'], string> = {
  no_email: 'Sin un correo válido', repeated: 'Su correo ya está en otra fila', inactive: 'De baja en el archivo',
};

function Review({ sheet, onCancel, onDone }: { sheet: Sheet; onCancel: () => void; onDone: (result: Result) => void }) {
  const gym = useGym();
  const now = today(gym.timezone);
  const plans = usePlans();
  const save = useAction(api.importMembers);
  const [mapping, setMapping] = useState<Mapping>(() => guessMapping(sheet));
  // Lo elegido a mano: el id de una tarifa, o null para entrar sin ella.
  const [chosen, setChosen] = useState<Record<string, string | null>>({});
  const [fallback, setFallback] = useState<Day | null>(null);

  const { members, skipped } = useMemo(() => readMembers(sheet, mapping), [sheet, mapping]);
  const filePlans = useMemo(() => countPlans(members), [members]);
  const planOf = (name: string | null) => (name === null ? null
    : name in chosen ? chosen[name] : plans.data?.find((p) => samePlan(p.name, name))?.id);

  const rows = members.map((member) => {
    const plan_id = planOf(member.plan) ?? null;
    const ends_on = member.ends_on ?? fallback;
    return { ...member, ends_on, plan_id: ends_on && ends_on >= now ? plan_id : null, wanted: plan_id };
  });
  const undated = rows.filter((r) => r.wanted && !r.ends_on).length;
  const expired = rows.filter((r) => r.wanted && r.ends_on && r.ends_on < now).length;
  const counted = new Set(plans.data?.filter((p) => p.credits !== null).map((p) => p.id));
  const unknown = rows.filter((r) => r.plan_id && counted.has(r.plan_id) && r.credits === null).length;
  const showsFallback = rows.some((r) => r.wanted && !r.ends_on) || fallback !== null;

  return (
    <>
      <Section title={plural(members.length, 'persona para importar', 'personas para importar')}>
        {mapping.email === null ? <Notice tone="warning">No encuentro la columna del correo. Elígela en «Columnas del archivo».</Notice>
          : <Preview rows={rows} now={now} planName={(id) => plans.data?.find((p) => p.id === id)?.name} />}
        <Mapper sheet={sheet} mapping={mapping} onChange={setMapping} />
        {skipped.length > 0 && mapping.email !== null && <SkippedPeople people={skipped} />}
      </Section>

      {filePlans.length > 0 && (
        <Section title="Tarifas">
          <Txt tone="muted">
            Elige a qué tarifa de tu centro corresponde cada una. ¿Falta alguna?{' '}
            <Link href="/manage/plans" style={{ textDecorationLine: 'underline' }}>Créala en Tarifas</Link> y vuelve: esto seguirá aquí.
          </Txt>
          <QueryState query={plans} />
          {plans.data && filePlans.map(({ name, count }) => (
            <Card key={name}>
              <Choice label={`${name} (${plural(count, 'persona', 'personas')})`} value={planOf(name) as string | null}
                onChange={(id) => setChosen({ ...chosen, [name]: id })}
                options={[...plans.data.map((p) => ({ value: p.id as string | null, label: p.name })), { value: null, label: 'Sin tarifa' }]} />
            </Card>
          ))}
          {showsFallback && (
            <Card>
              <Txt>{fallback ? 'A quien no trae fecha se le pondrá esta:' : `${plural(undated, 'persona no trae', 'personas no traen')} hasta cuándo tiene pagada la tarifa. Sin esa fecha entrarán sin tarifa.`}</Txt>
              {fallback ? (
                <>
                  <DateField label="La tarifa acaba el" value={fallback} min={now} onChange={setFallback} />
                  <Button small kind="secondary" title="Dejarlas sin tarifa" onPress={() => setFallback(null)} />
                </>
              ) : <Button small kind="secondary" title="Poner una fecha a todas" onPress={() => setFallback(addDays(now, 30))} />}
            </Card>
          )}
          {expired > 0 && <Txt tone="muted">{`${plural(expired, 'persona tiene', 'personas tienen')} la tarifa caducada y ${expired === 1 ? 'entrará' : 'entrarán'} sin ella.`}</Txt>}
          {unknown > 0 && <Txt tone="muted">{`De ${plural(unknown, 'persona', 'personas')} no pone cuántas clases le${unknown === 1 ? '' : 's'} quedan: se pondrán todas las de su tarifa.`}</Txt>}
        </Section>
      )}

      <View style={{ gap: 10 }}>
        <ErrorNotice error={save.error} />
        <Button title={`Importar ${plural(members.length, 'persona', 'personas')}`} busy={save.isPending}
          needs={{ 'alguien con correo': members.length > 0, 'elegir las tarifas': !!plans.data && filePlans.every((p) => planOf(p.name) !== undefined) }}
          onPress={() => save.mutate({
            gym: gym.id,
            rows: rows.map(({ email, full_name, phone, plan_id, ends_on, credits, paid }) => ({ email, full_name, phone, plan_id, ends_on, credits, paid })),
          }, { onSuccess: onDone })} />
        <Txt variant="small" tone="muted" style={{ textAlign: 'center' }}>No se les envía nada: les avisas tú después.</Txt>
        <Button kind="plain" title="Elegir otro archivo" onPress={onCancel} />
      </View>
    </>
  );
}

type PreviewRow = ImportedMember & { plan_id: string | null };

function Preview({ rows, now, planName }: { rows: PreviewRow[]; now: Day; planName: (id: string) => string | undefined }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 5);
  return (
    <>
      <List>
        {shown.map((r) => (
          <Row key={r.email} title={r.full_name} detail={[
            r.email, r.phone,
            r.plan_id && r.ends_on ? `${planName(r.plan_id)}, hasta el ${compactDate(r.ends_on, now)}${r.paid ? '' : ', sin pagar'}` : 'Sin tarifa',
          ].filter(Boolean).join(' · ')} />
        ))}
      </List>
      {rows.length > shown.length && <Button small kind="secondary" title={`Ver las ${rows.length}`} onPress={() => setAll(true)} />}
    </>
  );
}

function Mapper({ sheet, mapping, onChange }: { sheet: Sheet; mapping: Mapping; onChange: (mapping: Mapping) => void }) {
  const fields = Object.entries(FIELDS) as [FieldName, string][];
  const found = fields.filter(([field]) => mapping[field] !== null).map(([, label]) => label.toLowerCase());
  const options = [
    ...sheet.columns.map((label, value) => ({ value: value as number | null, label })).filter(({ value }) => sheet.rows.some((row) => row[value!])),
    { value: null, label: 'No viene' },
  ];
  return (
    <Disclosure title="Columnas del archivo" detail={found.length ? `Encontrado: ${found.join(', ')}` : 'Dinos qué hay en cada una'} startOpen={mapping.email === null}>
      {fields.map(([field, label]) => (
        <Choice key={field} label={label} options={options} value={mapping[field]} onChange={(column) => onChange({ ...mapping, [field]: column })} />
      ))}
    </Disclosure>
  );
}

function SkippedPeople({ people }: { people: Skipped[] }) {
  return (
    <Disclosure title={`${plural(people.length, 'fila no se importa', 'filas no se importan')}`} detail="Mira por qué">
      <List>{people.map((p, i) => <Row key={i} title={p.who || 'Fila sin nombre'} detail={WHY[p.why]} />)}</List>
    </Disclosure>
  );
}

/** Quien se ha importado y aún no se ha registrado. */
function Waiting() {
  const gym = useGym();
  const now = today(gym.timezone);
  const waiting = useWaitingMembers();
  const remove = useAction(api.removeWaiting);
  const people = waiting.data ?? [];
  const link = webUrl ? `en ${webUrl}/join/${gym.code}` : `en la app con el código ${gym.code}`;
  const message = `Hola: en ${gym.name} estrenamos app para reservar las clases. Regístrate ${link} con el correo en el que recibes este mensaje y confírmalo con el enlace que te llegará. Entrarás directamente, con tu tarifa si la tenías en marcha.`;
  const copy = async (text: string, said: string) => { await setStringAsync(text); toast(said); };

  if (!people.length) return waiting.error ? <ErrorNotice error={waiting.error} /> : null;
  return (
    <Section title="Faltan por registrarse">
      <Card>
        <Txt>{`Escríbeles un correo. Pon las direcciones en copia oculta (CCO) para que no se vean entre ellas.`}</Txt>
        <Button small kind="secondary" title={`Copiar ${plural(people.length, 'correo', 'correos')}`} onPress={() => copy(people.map((p) => p.email).join(', '), 'Correos copiados')} />
        <Button small kind="secondary" title="Copiar un mensaje" onPress={() => copy(message, 'Mensaje copiado')} />
        <Txt variant="small" tone="muted">Si alguien usa otro correo, te llegará como alta por aceptar y tendrás que ponerle la tarifa tú. Lo que nadie use se borra a los 90 días.</Txt>
      </Card>
      <ErrorNotice error={remove.error} />
      <List>
        {people.slice(0, 50).map((p) => (
          <Row key={p.id} title={p.full_name} detail={[p.email, p.plans && p.ends_on && `${p.plans.name}, hasta el ${compactDate(p.ends_on, now)}`].filter(Boolean).join(' · ')}
            right={<IconButton icon={Trash} tone="muted" label={`Quitar a ${p.full_name}`} onPress={() => confirm(`¿Quitar a ${p.full_name}?`,
              'Si se registra, tendrás que aceptar su alta y ponerle la tarifa.', 'Quitar', () => remove.mutate({ gym: gym.id, id: p.id }))} />} />
        ))}
      </List>
      {people.length > 50 && <Txt variant="small" tone="muted">{`Y ${people.length - 50} más.`}</Txt>}
      <Button small kind="plain" title="Quitar a todos" onPress={() => confirm('¿Quitar a todos los que faltan?',
        'Se borran sus datos. Podrás volver a importarlos con el archivo.', 'Quitar', () => remove.mutate({ gym: gym.id }))} />
    </Section>
  );
}
