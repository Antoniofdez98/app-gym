import { Linking, View } from 'react-native';

import { useAuth } from '@/lib/auth';
import { api, useAction } from '@/lib/queries';
import { webUrl } from '@/lib/supabase';

import { AuthForm } from './auth-form';
import { DeleteAccount } from './delete-account';
import { Button, ErrorNotice, Txt } from './ui';

const RULES = [
  'Trata a los demás con respeto: nada de insultos, acoso ni odio.',
  'No pongas contenido sexual, violento o ilegal, ni fotos de otras personas sin su permiso.',
  'Usa tu nombre y no te hagas pasar por nadie.',
];

/** Las normas de uso, antes de entrar por primera vez y cuando cambian. Las tiendas exigen que no se puedan saltar. */
export function TermsGate() {
  const { signOut } = useAuth();
  const accept = useAction(api.acceptTerms, { first: [['account']] });
  return (
    <AuthForm title="Normas de uso" intro="En la app, la gente de tu centro ve tu nombre, tu foto y tus resultados. Antes de entrar:">
      <View style={{ gap: 12 }}>
        {RULES.map((rule) => <Txt key={rule}>{rule}</Txt>)}
        <Txt>Si ves algo que no cumple, pulsa «Denunciar». Quien no respete las normas puede quedarse sin acceso.</Txt>
      </View>
      <Button title="Leer las normas completas" kind="secondary" onPress={() => Linking.openURL(`${webUrl}/normas`)} />
      <ErrorNotice error={accept.error} />
      <Button title="Aceptar y entrar" busy={accept.isPending} onPress={() => accept.mutate()} />
      <Button title="Cerrar sesión" kind="plain" onPress={signOut} />
      <DeleteAccount />
    </AuthForm>
  );
}
