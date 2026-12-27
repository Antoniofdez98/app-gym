import { router } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';

import { acceptanceRows, contractCopy, parseContract, type Acceptance } from '@/lib/contract';
import { useContractToAccept } from '@/lib/queries';
import { saveText } from '@/lib/save-text';
import { fonts, useColors } from '@/theme';

import { Button, Card, Empty, Txt } from './ui';

/** El contrato, para leerlo. Los huecos sin rellenar van marcados. */
export function ContractText({ body }: { body: string }) {
  const colors = useColors();
  const blocks = useMemo(() => parseContract(body), [body]);
  return (
    <View style={{ gap: 12 }}>
      {blocks.map(({ kind, spans }, i) => {
        const text = spans.map((s, n) => (
          <Txt key={n} style={[
            s.style === 'bold' && { fontFamily: fonts.semibold },
            s.style === 'gap' && { fontFamily: fonts.semibold, color: colors.warning, backgroundColor: colors.warningSoft },
          ]}>{s.style === 'gap' ? `[${s.text}]` : s.text}</Txt>
        ));
        if (kind === 'title' || kind === 'heading') {
          return <Txt key={i} variant={kind === 'title' ? 'heading' : 'strong'} accessibilityRole="header" style={{ marginTop: i ? 10 : 0 }}>{spans.map((s) => s.text).join('')}</Txt>;
        }
        if (kind === 'paragraph') return <Txt key={i} selectable>{text}</Txt>;
        return (
          <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
            <Txt aria-hidden>•</Txt>
            <Txt selectable style={{ flex: 1 }}>{text}</Txt>
          </View>
        );
      })}
    </View>
  );
}

/** Lo que solo se puede hacer con el contrato aceptado: si falta, dice por qué y lleva a él. */
export function NeedsContract({ children }: { children: ReactNode }) {
  if (!useContractToAccept().data?.required) return children;
  return (
    <Empty action={<Button small title="Leer el contrato" onPress={() => router.push('/manage/contract')} />}>
      Antes de añadir socios hay que aceptar el contrato de datos. Se lee y se acepta aquí mismo.
    </Empty>
  );
}

/** Quién aceptó un contrato, y su copia. */
export function AcceptedContract({ acceptance, contractId, body, timeZone }: {
  acceptance: Acceptance; contractId: string; body: string; timeZone: string;
}) {
  return (
    <Card>
      {acceptanceRows(acceptance, timeZone).map(([name, value]) => (
        <View key={name}>
          <Txt variant="small" tone="muted">{name}</Txt>
          <Txt selectable>{value}</Txt>
        </View>
      ))}
      <Button small kind="secondary" title="Guardar una copia"
        onPress={() => saveText(`contrato-datos-barzen-${acceptance.accepted_at.slice(0, 10)}.txt`, contractCopy(body, contractId, acceptance, timeZone))} />
    </Card>
  );
}
