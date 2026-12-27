import { useState } from 'react';
import { View } from 'react-native';

import { AcceptedContract, ContractText } from '@/components/contract';
import { Check } from '@/components/icons';
import { Button, Disclosure, Empty, ErrorNotice, Field, Notice, Option, QueryState, Screen, Section, styles, toast, Txt } from '@/components/ui';
import { useAuth, useGym } from '@/lib/auth';
import { isTaxId } from '@/lib/contract';
import { isEmail } from '@/lib/format';
import { api, useAcceptedContracts, useAction, useContractText, useContractToAccept } from '@/lib/queries';
import { useColors } from '@/theme';

/** El contrato de datos entre el centro y Barzen: leerlo, aceptarlo y guardar una copia. */
export default function Contract() {
  const gym = useGym();
  const pending = useContractToAccept();
  const accepted = useAcceptedContracts();
  const text = useContractText(pending.data?.contract_id);
  const old = accepted.data ?? [];
  return (
    <Screen sub title="Contrato de datos" onRefresh={() => Promise.all([pending.refetch(), accepted.refetch(), text.refetch()])}>
      <QueryState query={pending} />
      {pending.data && (
        <>
          <Notice tone={pending.data.required ? 'warning' : 'primary'}>
            {pending.data.required
              ? 'Dice cómo cuida Barzen los datos de tus socios. La ley lo exige, y hasta aceptarlo no puedes añadir a nadie.'
              : 'El contrato ha cambiado. Léelo y acepta el nuevo; mientras tanto, todo sigue funcionando igual.'}
          </Notice>
          <QueryState query={text} />
          {!!text.data && (
            <>
              <ContractText body={text.data} />
              {/* Con otro texto se empieza de nuevo: lo marcado era para el anterior. */}
              <AcceptForm key={pending.data.contract_id} contract={pending.data.contract_id} last={old[0]} />
            </>
          )}
        </>
      )}
      <QueryState query={accepted} />
      {pending.data === null && accepted.data?.length === 0 && <Empty>Tu centro no tiene ningún contrato por aceptar aquí.</Empty>}
      {old.map((a) => (
        <Section key={a.id} title="Aceptado">
          <AcceptedContract acceptance={a} contractId={a.contract_id} body={a.data_contracts.body} timeZone={gym.timezone} />
          <Disclosure title="Leer lo que se aceptó"><ContractText body={a.data_contracts.body} /></Disclosure>
        </Section>
      ))}
    </Screen>
  );
}

type Details = { company: string; tax_id: string; address: string; signer: string; signer_id: string; signer_role: string; contact_email: string };

function AcceptForm({ contract, last }: { contract: string; last?: Details }) {
  const gym = useGym();
  const { profile, session } = useAuth();
  const [details, setDetails] = useState<Details>(() => ({
    company: last?.company ?? '', tax_id: last?.tax_id ?? '', address: last?.address ?? '',
    signer: last?.signer ?? profile?.full_name ?? '', signer_id: last?.signer_id ?? '', signer_role: last?.signer_role ?? '',
    contact_email: last?.contact_email ?? session?.user.email ?? '',
  }));
  const [entitled, setEntitled] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const accept = useAction(api.acceptContract);
  const input = (key: keyof Details) => ({ value: details[key], onChangeText: (value: string) => setDetails({ ...details, [key]: value }) });
  const wrongId = (value: string) => value.trim().length >= 9 && !isTaxId(value) && 'Son 9 letras y números, por ejemplo B12345678 o 12345678Z.';
  const long = (value: string, least: number) => value.trim().length >= least;
  return (
    <Section title="Aceptar el contrato">
      <View style={styles.form}>
        <Field label="Nombre o razón social del centro" {...input('company')} maxLength={120} hint="El del negocio, como sale en sus facturas." />
        <Field label="NIF del centro" {...input('tax_id')} maxLength={14} autoCapitalize="characters" autoCorrect={false} error={wrongId(details.tax_id)} />
        <Field label="Domicilio del centro" {...input('address')} maxLength={200} />
        <Field label="Quién lo acepta" {...input('signer')} maxLength={120} hint="Nombre y apellidos." />
        <Field label="Su DNI o NIE" {...input('signer_id')} maxLength={14} autoCapitalize="characters" autoCorrect={false} error={wrongId(details.signer_id)} />
        <Field label="Su cargo" {...input('signer_role')} maxLength={80} placeholder="Titular, administración…" />
        <Field label="Correo para asuntos de datos" {...input('contact_email')} maxLength={254} inputMode="email" autoCapitalize="none" autoCorrect={false}
          hint="Ahí avisaremos si hay un problema con los datos o cambia el contrato." />
        <Tick checked={entitled} onPress={() => setEntitled(!entitled)}>Puedo firmar en nombre del centro.</Tick>
        <Tick checked={agreed} onPress={() => setAgreed(!agreed)}>He leído el contrato de datos y lo acepto.</Tick>
        <ErrorNotice error={accept.error} />
        <Button title="Aceptar el contrato" busy={accept.isPending}
          needs={{
            'el nombre del centro': long(details.company, 2), 'su NIF': isTaxId(details.tax_id), 'su domicilio': long(details.address, 5),
            'quién lo acepta': long(details.signer, 3), 'su DNI o NIE': isTaxId(details.signer_id), 'su cargo': long(details.signer_role, 2),
            'el correo': isEmail(details.contact_email), 'marcar las dos casillas': entitled && agreed,
          }}
          onPress={() => accept.mutate({
            p_gym: gym.id, p_contract: contract, p_company: details.company, p_tax_id: details.tax_id, p_address: details.address,
            p_signer: details.signer, p_signer_id: details.signer_id, p_signer_role: details.signer_role, p_contact_email: details.contact_email,
          }, { onSuccess: () => toast('Contrato aceptado') })} />
        <Txt variant="small" tone="muted">Queda guardado quién lo acepta, con qué cuenta, cuándo y qué texto. Después podrás guardar una copia.</Txt>
      </View>
    </Section>
  );
}

function Tick({ checked, onPress, children }: { checked: boolean; onPress: () => void; children: string }) {
  const colors = useColors();
  return (
    <Option role="checkbox" checked={checked} label={children} onPress={onPress} style={[styles.row, { minHeight: 44 }]}>
      <View style={{
        width: 28, height: 28, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center',
        backgroundColor: checked ? colors.primary : colors.background, borderColor: checked ? colors.primaryEdge : colors.outline,
      }}>
        {checked && <Check color={colors.onPrimary} size={18} />}
      </View>
      <Txt style={{ flex: 1 }}>{children}</Txt>
    </Option>
  );
}
