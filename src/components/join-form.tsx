import { useState } from 'react';

import { useAuth } from '@/lib/auth';
import { api, useAction } from '@/lib/queries';

import { Button, ErrorNotice, Field } from './ui';

export function JoinForm({ initialCode = '', onJoined }: { initialCode?: string; onJoined?: () => void }) {
  const { selectGym, refresh } = useAuth();
  const [code, setCode] = useState(initialCode);
  const join = useAction(async (value: string) => {
    const gym = await api.joinGym(value);
    selectGym(gym);
    await refresh();
  });
  return (
    <>
      <Field label="Código del centro" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false}
        hint="Te lo da tu box, gimnasio o estudio. Si te han invitado por correo, no lo necesitas: abre ese correo." />
      <ErrorNotice error={join.error} />
      <Button title="Unirme" busy={join.isPending} disabled={!code.trim()}
        onPress={() => join.mutate(code, { onSuccess: onJoined })} />
    </>
  );
}
