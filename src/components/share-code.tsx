import { setStringAsync } from 'expo-clipboard';
import { Linking, View } from 'react-native';

import { webUrl } from '@/lib/supabase';

import { Button, Notice, styles, toast, Txt } from './ui';

/** Lo que se hace siempre con un enlace: copiarlo o mandarlo. */
function SendLink({ link, message }: { link: string; message: string }) {
  return (
    <View style={styles.wrap}>
      <Button small title="Copiar enlace" onPress={async () => { await setStringAsync(link); toast('Enlace copiado'); }} />
      <Button small kind="secondary" title="Enviar por WhatsApp"
        onPress={() => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(`${message} ${link}`)}`)} />
    </View>
  );
}

/** Enlace para que alguien pase a administrar un gimnasio. Solo se puede ver al crearlo. */
export function InviteLink({ email, token }: { email: string; token: string }) {
  const link = `${webUrl ?? 'appgym:/'}/invite/${token}`;
  return (
    <View style={{ gap: 10 }}>
      <Notice tone="success">
        <Txt variant="strong">{`Envía este enlace a ${email}`}</Txt>
        {'\n'}
        <Txt selectable>{link}</Txt>
        {'\n'}
        <Txt variant="small">Sirve una vez, durante 7 días y solo con ese correo. Cópialo ahora: no se vuelve a mostrar.</Txt>
      </Notice>
      <SendLink link={link} message="Ya puedes administrar tu centro en la app. Crea tu cuenta con este enlace:" />
    </View>
  );
}

/** Código y enlace para unirse a un gimnasio, listos para enviar. */
export function ShareCode({ gym: { code, name } }: { gym: { code: string; name: string } }) {
  const link = webUrl && `${webUrl}/join/${code}`;
  return (
    <View style={{ gap: 14 }}>
      <Txt>Envía el enlace a tus socios. Cuando creen su cuenta, te saldrán en Gestión para que los aceptes.</Txt>
      <View>
        <Txt variant="small" tone="muted">Código</Txt>
        <Txt variant="title" accessibilityRole="text" selectable>{code}</Txt>
      </View>
      {!!link && (
        <View>
          <Txt variant="small" tone="muted">Enlace</Txt>
          <Txt selectable>{link}</Txt>
        </View>
      )}
      {!!link && <SendLink link={link} message={`Ya puedes reservar tus clases de ${name} desde el móvil. Crea tu cuenta aquí:`} />}
    </View>
  );
}
