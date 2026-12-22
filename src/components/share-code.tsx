import { View } from 'react-native';

import { webUrl } from '@/lib/supabase';

import { Card, Txt } from './ui';

/** Código y enlace para unirse a un gimnasio, listos para copiar. */
export function ShareCode({ code }: { code: string }) {
  return (
    <Card>
      <View>
        <Txt variant="small" tone="muted">Código</Txt>
        <Txt variant="title" selectable>{code}</Txt>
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
