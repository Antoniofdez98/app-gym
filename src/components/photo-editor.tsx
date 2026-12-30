import { View } from 'react-native';

import { useAuth, type Profile } from '@/lib/auth';
import { pickPhoto } from '@/lib/photo';
import { api, useAction } from '@/lib/queries';

import { Avatar, Button, confirm, ErrorNotice, styles, toast, Txt } from './ui';

/** La foto de esta persona, la misma en todos sus centros. Se guarda al elegirla. */
export function PhotoEditor({ profile }: { profile: Profile }) {
  const several = useAuth().profiles.length > 1;
  const save = useAction(async () => {
    const image = await pickPhoto();
    if (image) await api.setPhoto({ profile: profile.id, image });
    return !!image;
  });
  const remove = useAction(api.setPhoto);
  return (
    <>
      <View style={[styles.row, { gap: 16 }]}>
        <Avatar name={profile.full_name} photo={profile.photo} size={84} />
        <View style={{ flex: 1, gap: 8 }}>
          <View style={styles.wrap}>
            <Button small kind="secondary" title={profile.photo ? 'Cambiar foto' : 'Poner foto'} busy={save.isPending}
              onPress={() => save.mutate(undefined, { onSuccess: (saved) => saved && toast('Foto guardada') })} />
            {profile.photo && (
              <Button small kind="plain" title="Quitar" label="Quitar foto" busy={remove.isPending}
                onPress={() => confirm('¿Quitar tu foto?', 'Se verán tus iniciales.', 'Quitar foto',
                  () => remove.mutate({ profile: profile.id, image: null }, { onSuccess: () => toast('Foto quitada') }))} />
            )}
          </View>
          <Txt variant="small" tone="muted">{`La ${profile.photo ? 've' : 'verá'} la gente de ${several ? 'todos tus centros' : profile.gyms.name}.`}</Txt>
        </View>
      </View>
      <ErrorNotice error={save.error ?? remove.error} />
    </>
  );
}
