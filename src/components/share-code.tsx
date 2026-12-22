import { View } from 'react-native';

import { webUrl } from '@/lib/supabase';

import { Card, Notice, Txt } from './ui';

/** Enlace para que alguien pase a administrar un gimnasio. Solo se puede ver al crearlo. */
export function InviteLink({ email, token }: { email: string; token: string }) {
  return (
    <Notice tone="success">
      <Txt variant="strong">{`Envía este enlace a ${email}`}</Txt>
      {'\n'}
      <Txt selectable>{`${webUrl ?? 'appgym:/'}/invite/${token}`}</Txt>
      {'\n'}
      <Txt variant="small">Sirve una vez, durante 7 días y solo con ese correo. Cópialo ahora: no se vuelve a mostrar.</Txt>
    </Notice>
  );
}

/** Código y enlace para unirse a un gimnasio, listos para copiar. */
export function ShareCode({ code }: { code: string }) {
  return (
    <Card>
      <View>
        <Txt variant="small" tone="muted">Código</Txt>
        <Txt variant="title" accessibilityRole="text" selectable>{code}</Txt>
      </View>
      {webUrl && (
        <View>
          <Txt variant="small" tone="muted">Enlace</Txt>
          <Txt selectable>{`${webUrl}/join/${code}`}</Txt>
        </View>
      )}
    </Card>
  );
}
