import { setStringAsync } from 'expo-clipboard';
import { Linking, View } from 'react-native';

import { errorMessage } from '@/lib/errors';
import type { NewInvite } from '@/lib/queries';
import { webUrl } from '@/lib/supabase';

import { Button, Notice, styles, toast, Txt } from './ui';

/** Lo que se hace siempre con un enlace: copiarlo o mandarlo. Con `email`, también desde el correo de quien lo envía. */
function SendLink({ link, message, email }: { link: string; message: string; email?: { to: string; subject: string } }) {
  const text = encodeURIComponent(`${message} ${link}`);
  return (
    <View style={styles.wrap}>
      <Button small title="Copiar enlace" onPress={async () => { await setStringAsync(link); toast('Enlace copiado'); }} />
      <Button small kind="secondary" title="Enviar por WhatsApp"
        onPress={() => Linking.openURL(`https://wa.me/?text=${text}`)} />
      {email && (
        <Button small kind="secondary" title="Enviar por correo"
          onPress={() => Linking.openURL(`mailto:${encodeURIComponent(email.to)}?subject=${encodeURIComponent(email.subject)}&body=${text}`)} />
      )}
    </View>
  );
}

/**
 * Invitación de un solo uso para administrar un gimnasio o, con `gym`, para ser socio de él: dice si ha salido
 * el correo y deja el enlace para mandarlo por otra vía. Solo se puede ver al crearla.
 */
export function InviteLink({ email, invite: { token, problem }, gym }: { email: string; invite: NewInvite; gym?: string }) {
  const link = `${webUrl ?? 'appgym:/'}/invite/${token}`;
  return (
    <View style={{ gap: 10 }}>
      <Notice tone={problem ? 'warning' : 'success'}>
        <Txt variant="strong">{problem ? `Envía tú este enlace a ${email}` : `Invitación enviada a ${email}`}</Txt>
        {'\n'}
        <Txt>
          {problem ? `${errorMessage(problem)} La invitación está creada y el enlace funciona.`
            : 'Si no le llega en unos minutos, que mire en el correo no deseado. También puedes mandarle tú el enlace:'}
        </Txt>
        {'\n'}
        <Txt selectable>{link}</Txt>
        {'\n'}
        <Txt variant="small">Sirve una vez, durante 7 días y solo con ese correo. Cópialo ahora: no se vuelve a mostrar.</Txt>
      </Notice>
      {gym
        ? <SendLink link={link} message={`Ya puedes reservar tus clases de ${gym}. Entra con este enlace, que es solo para ti:`} email={problem ? { to: email, subject: gym } : undefined} />
        : <SendLink link={link} message="Ya puedes administrar tu centro en la app. Crea tu cuenta con este enlace:" />}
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
