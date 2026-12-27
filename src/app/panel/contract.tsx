import { useState } from 'react';
import { View } from 'react-native';

import { AcceptedContract, ContractText } from '@/components/contract';
import { PlatformScreen } from '@/components/platform-screen';
import { Button, Columns, confirm, Disclosure, ErrorNotice, Field, Notice, QueryState, Section, styles, toast, Txt } from '@/components/ui';
import { contractGaps, signedAt } from '@/lib/contract';
import { api, useAction, useContracts, useGyms } from '@/lib/queries';

const ZONE = 'Europe/Madrid';

/** El contrato de datos con los centros: su texto, si se está pidiendo y quién lo ha aceptado. */
export default function PlatformContract() {
  const contracts = useContracts();
  const gyms = useGyms();
  const { texts = [], accepted = [], waived = [] } = contracts.data ?? {};
  const draft = texts.find((t) => !t.published_at);
  const active = texts.find((t) => t.active);
  // Apagado, se puede volver a encender el último que se usó.
  const last = active ?? texts.find((t) => t.published_at);
  return (
    <PlatformScreen title="Contrato de datos" columns onRefresh={() => Promise.all([contracts.refetch(), gyms.refetch()])}>
      <QueryState query={contracts} />
      {contracts.data && (
        <Columns
          main={(
            <>
              <Switch active={!!active} draft={draft} last={last} />
              <Editor key={draft?.updated_at ?? last?.id} saved={draft?.body ?? last?.body ?? ''} />
              {last && (
                <Disclosure title={active ? 'El que se está pidiendo' : 'El último que se pidió'} detail={`Activado el ${signedAt(last.published_at!, ZONE)}`}>
                  <ContractText body={last.body} />
                </Disclosure>
              )}
            </>
          )}
          aside={(
            <Section title="Centros">
              <Txt tone="muted">A los que lo tengan firmado aparte, o sean de demostración, no se les pide.</Txt>
              <QueryState query={gyms} empty="Todavía no hay ninguno." />
              {gyms.data?.map((g) => (
                <GymContract key={g.id} gym={g} waived={waived.includes(g.id)} current={active?.id} texts={texts}
                  accepted={accepted.filter((a) => a.gym_id === g.id)} />
              ))}
            </Section>
          )} />
      )}
    </PlatformScreen>
  );
}

type Contracts = NonNullable<ReturnType<typeof useContracts>['data']>;
type Text = Contracts['texts'][number];

function Switch({ active, draft, last }: { active: boolean; draft?: Text; last?: Text }) {
  const activate = useAction(api.activateContract);
  const deactivate = useAction(api.deactivateContract);
  const gaps = draft ? contractGaps(draft.body) : [];
  const start = (text: Text) => confirm(
    active ? '¿Pedir el texto nuevo?' : '¿Pedir el contrato a los centros?',
    active ? 'Los centros que aceptaron el anterior verán el nuevo y podrán seguir trabajando. El texto ya no se podrá cambiar.'
      : 'Quien no lo tenga aceptado no podrá añadir socios hasta aceptarlo. Actívalo solo cuando la asesoría haya dado por bueno el texto y esta forma de aceptarlo. El texto ya no se podrá cambiar.',
    'Activar', () => activate.mutate(text.id, { onSuccess: () => toast('Contrato activado') }));
  return (
    <Section title={active ? 'Se está pidiendo' : 'Apagado'}>
      <Notice tone={active ? 'success' : 'primary'}>
        {active ? 'Los centros tienen que aceptarlo para añadir socios.' : 'Ningún centro lo ve. No se pide a nadie hasta que lo actives.'}
      </Notice>
      {gaps.length > 0 && <Notice tone="warning">{['Al borrador le falta por rellenar:', ...new Set(gaps)].join('\n• ')}</Notice>}
      <ErrorNotice error={activate.error ?? deactivate.error} />
      <View style={styles.wrap}>
        {draft && <Button small title={active ? 'Activar el borrador' : 'Activar'} disabled={gaps.length > 0} busy={activate.isPending} onPress={() => start(draft)} />}
        {!draft && !active && last && <Button small title="Volver a activar" busy={activate.isPending} onPress={() => start(last)} />}
        {active && (
          <Button small kind="secondary" title="Dejar de pedirlo" busy={deactivate.isPending}
            onPress={() => confirm('¿Dejar de pedir el contrato?', 'Lo que ya se ha aceptado se conserva.', 'Dejar de pedirlo', () => deactivate.mutate())} />
        )}
      </View>
    </Section>
  );
}

function Editor({ saved }: { saved: string }) {
  const [body, setBody] = useState(saved);
  const [preview, setPreview] = useState(false);
  const save = useAction(api.saveContractDraft);
  const changed = body.trim() !== saved.trim();
  return (
    <Disclosure title="Borrador" detail="Cambiar el texto o pegar otro" startOpen={!saved}>
      {preview ? <ContractText body={body} /> : (
        <Field label="Texto del contrato" value={body} onChangeText={setBody} multiline maxLength={100000} style={{ height: 420 }}
          hint="Una línea que empieza por «# » es un título; por «## », un apartado; por «- », un punto de una lista. **Negrita**. Entre [[ y ]], lo que falta por rellenar." />
      )}
      <ErrorNotice error={save.error} />
      <View style={styles.wrap}>
        <Button small title="Guardar borrador" disabled={!changed || !body.trim()} busy={save.isPending}
          onPress={() => save.mutate(body, { onSuccess: () => toast('Borrador guardado') })} />
        <Button small kind="secondary" title={preview ? 'Seguir escribiendo' : 'Ver cómo queda'} onPress={() => setPreview(!preview)} />
      </View>
    </Disclosure>
  );
}

function GymContract({ gym, waived, current, texts, accepted }: {
  gym: { id: string; name: string }; waived: boolean; current?: string; texts: Text[]; accepted: Contracts['accepted'];
}) {
  const waive = useAction(api.setContractWaiver);
  const [a] = accepted;
  const state = waived ? 'No se le pide' : !a ? 'Sin aceptar' : current && a.contract_id !== current ? 'Aceptó un texto anterior' : 'Aceptado';
  return (
    <Disclosure title={gym.name} detail={state}>
      {accepted.map((one) => (
        <AcceptedContract key={one.id} acceptance={one} contractId={one.contract_id} timeZone={ZONE}
          body={texts.find((t) => t.id === one.contract_id)?.body ?? ''} />
      ))}
      {!a && <Txt tone="muted">{waived ? 'Lo tiene firmado aparte o no lo necesita.' : 'Si ya lo ha firmado fuera de la app, márcalo aquí.'}</Txt>}
      <ErrorNotice error={waive.error} />
      <Button small kind="secondary" title={waived ? 'Volver a pedírselo' : 'No pedírselo'} label={`${waived ? 'Volver a pedírselo' : 'No pedírselo'}: ${gym.name}`}
        busy={waive.isPending} onPress={() => waive.mutate({ gym: gym.id, waived: !waived })} />
    </Disclosure>
  );
}
