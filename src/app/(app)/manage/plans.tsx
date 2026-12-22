import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Choice, confirm, ErrorNotice, Field, QueryState, Screen, Section, styles, Txt } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { money, parseInteger, parseNumber } from '@/lib/format';
import { api, useAction, usePlans } from '@/lib/queries';

export default function Plans() {
  const plans = usePlans();
  const archive = useAction(api.archivePlan);
  return (
    <Screen onRefresh={plans.refetch}>
      <Section title="Tarifas a la venta">
        <QueryState query={plans} empty="Todavía no hay tarifas. Crea la primera aquí abajo." />
        <ErrorNotice error={archive.error} />
        {plans.data?.map((p) => (
          <Card key={p.id}>
            <View style={styles.between}>
              <View style={{ flex: 1 }}>
                <Txt variant="heading">{p.name}</Txt>
                <Txt variant="small" tone="muted">
                  {p.kind === 'pack' ? `${p.credits} clases, caduca a los ${p.valid_days} días`
                    : p.weekly_limit ? `Mensual, ${p.weekly_limit} clases por semana` : 'Mensual, ilimitada'}
                </Txt>
              </View>
              <Txt variant="title">{money(p.price_cents)}</Txt>
            </View>
            <View style={styles.wrap}>
              <Button small kind="plain" title="Retirar" label={`Retirar ${p.name}`} onPress={() => confirm(`¿Retirar «${p.name}»?`,
                'Ya no se podrá asignar. Quien la tenga contratada la conserva.', 'Retirar', () => archive.mutate(p.id))} />
            </View>
          </Card>
        ))}
      </Section>
      <NewPlan key={plans.data?.length} />
    </Screen>
  );
}

function NewPlan() {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'monthly' | 'pack'>('monthly');
  const [price, setPrice] = useState('');
  const [limit, setLimit] = useState('');
  const [credits, setCredits] = useState('10');
  const [days, setDays] = useState('90');
  const gym = useGym();
  const add = useAction(api.addPlan);

  const euros = parseNumber(price);
  const weekly = limit.trim() ? parseInteger(limit) : null;
  const pack = { credits: parseInteger(credits), valid_days: parseInteger(days) };
  const valid = !!name.trim() && euros !== null
    && (kind === 'monthly' ? !limit.trim() || !!weekly : !!pack.credits && !!pack.valid_days);

  return (
    <Section title="Nueva tarifa">
      <Card>
        <Field label="Nombre" value={name} onChangeText={setName} maxLength={60} placeholder="3 días por semana" />
        <Choice label="Tipo" value={kind} onChange={setKind}
          options={[{ value: 'monthly', label: 'Mensual' }, { value: 'pack', label: 'Bono de clases' }]} />
        <Field label="Precio (€)" value={price} onChangeText={setPrice} inputMode="decimal" />
        {kind === 'monthly' ? (
          <Field label="Clases por semana" value={limit} onChangeText={setLimit} inputMode="numeric" hint="Déjalo vacío si es ilimitada." />
        ) : (
          <View style={styles.fields}>
            <Field label="Clases" value={credits} onChangeText={setCredits} inputMode="numeric" />
            <Field label="Caduca (días)" value={days} onChangeText={setDays} inputMode="numeric" />
          </View>
        )}
        <ErrorNotice error={add.error} />
        <Button title="Crear tarifa" busy={add.isPending} disabled={!valid} onPress={() => add.mutate({
          gym_id: gym.id, name: name.trim(), kind, price_cents: Math.round(euros! * 100),
          ...(kind === 'monthly' ? { weekly_limit: weekly } : pack),
        })} />
      </Card>
    </Section>
  );
}
