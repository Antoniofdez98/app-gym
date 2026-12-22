import { useAuth, type Profile } from '@/lib/auth';

import { Choice } from './ui';

const label = (p: Profile) =>
  p.gyms.name + (!p.gyms.active ? ' (cerrado)' : p.status === 'pending' ? ' (pendiente)' : p.status === 'blocked' ? ' (bloqueado)' : '');

/** Solo aparece si la persona tiene ficha en más de un box. */
export function GymSwitcher() {
  const { profiles, profile, selectGym } = useAuth();
  if (profiles.length < 2 || !profile) return null;
  return (
    <Choice label="Estás en" value={profile.gym_id} onChange={selectGym}
      options={profiles.map((p) => ({ value: p.gym_id, label: label(p) }))} />
  );
}
