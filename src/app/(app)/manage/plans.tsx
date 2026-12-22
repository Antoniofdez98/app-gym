import { useState } from 'react';
import { View } from 'react-native';

import { Trash } from '@/components/icons';
import { Button, Choice, Columns, confirm, Disclosure, ErrorNotice, Field, IconButton, List, QueryState, Row, Screen, styles, toast, Txt, useWide } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { money, parseInteger, parseNumber } from '@/lib/format';
import { api, useAction, usePlans } from '@/lib/queries';

export default function Plans() {
  const plans = usePlans();
  const archive = useAction(api.archivePlan);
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
                    detail={p.kind === 'pack' ? `${p.credits} clases, caduca a los ${p.valid_days} días`
                      : p.weekly_limit ? `Mensual, ${p.weekly_limit} clases por semana` : 'Mensual, ilimitada'}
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
        aside={plans.data && <NewPlan key={plans.data.length} first={plans.data.length === 0} />} />
    </Screen>
  );
}

/** El importe se guarda en céntimos, en un entero de 32 bits. */
const MAX_EUROS = 100_000;

function NewPlan({ first }: { first: boolean }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'monthly' | 'pack'>('monthly');
  const [price, setPrice] = useState('');
  const [limit, setLimit] = useState('');
  const [credits, setCredits] = useState('10');
  const [days, setDays] = useState('90');
  const gym = useGym();
  const wide = useWide();
  const add = useAction(api.addPlan);

  const euros = parseNumber(price);
  const weekly = limit.trim() ? parseInteger(limit) : null;
  const pack = { credits: parseInteger(credits), valid_days: parseInteger(days) };
  const tooMuch = euros !== null && euros > MAX_EUROS;

  return (
    <Disclosure title="Nueva tarifa" detail="Mensualidad o bono de clases" startOpen={first || wide}>
        <Field label="Nombre" value={name} onChangeText={setName} maxLength={60} placeholder="3 días por semana" />
        <Choice label="Tipo" value={kind} onChange={setKind}
          options={[{ value: 'monthly', label: 'Mensual' }, { value: 'pack', label: 'Bono de clases' }]} />
        <Field label="Precio (€)" value={price} onChangeText={setPrice} inputMode="decimal"
          error={tooMuch ? 'Ese precio es demasiado alto.' : !!price.trim() && euros === null && 'Escribe solo el número, por ejemplo 59,90'} />
        {kind === 'monthly' ? (
          <Field label="Clases por semana" value={limit} onChangeText={setLimit} inputMode="numeric" hint="Déjalo vacío si es ilimitada." />
        ) : (
          <View style={styles.fields}>
            <Field label="Clases" value={credits} onChangeText={setCredits} inputMode="numeric" />
            <Field label="Caduca (días)" value={days} onChangeText={setDays} inputMode="numeric" />
          </View>
        )}
        <ErrorNotice error={add.error} />
        <Button title="Crear tarifa" busy={add.isPending}
          needs={{
            'el nombre': !!name.trim(), 'el precio': euros !== null && !tooMuch,
            ...(kind === 'monthly' ? { 'un número de clases válido': !limit.trim() || !!weekly }
              : { 'las clases del bono': !!pack.credits, 'los días de caducidad': !!pack.valid_days }),
          }}
          onPress={() => add.mutate({
          gym_id: gym.id, name: name.trim(), kind, price_cents: Math.round(euros! * 100),
          ...(kind === 'monthly' ? { weekly_limit: weekly } : pack),
        }, { onSuccess: () => toast('Tarifa creada') })} />
    </Disclosure>
  );
}
