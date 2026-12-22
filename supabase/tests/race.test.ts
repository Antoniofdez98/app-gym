/**
 * Peticiones simultáneas contra el servidor local, que las pruebas en SQL no pueden hacer.
 * Usa los datos de demostración y los modifica: `npx supabase db reset` los devuelve.
 */
import assert from 'node:assert/strict';
import { before, test } from 'node:test';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
// La clave pública de toda instalación local de Supabase.
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const GYM = '00000000-0000-4000-9000-000000000001';
const WOD = '00000000-0000-4000-c000-000000000001';

const people: Record<string, SupabaseClient> = {};
const members = Array.from({ length: 12 }, (_, i) => `socio${i + 1}`);

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const outcome = (r: { data: unknown; error: { message: string } | null }) => r.error?.message ?? String(r.data);
const tally = (results: string[]) =>
  results.reduce<Record<string, number>>((all, r) => ({ ...all, [r]: (all[r] ?? 0) + 1 }), {});

async function newClass(date: string, time: string, capacity: number) {
  const { data, error } = await people.coach.rpc('create_session', {
    p_class_type: WOD, p_day: date, p_time: time, p_duration: 60, p_capacity: capacity,
  });
  assert.equal(error, null);
  return data as string;
}

before(async () => {
  await Promise.all(['admin', 'coach', 'atleta', ...members].map(async (name) => {
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await client.auth.signInWithPassword({ email: `${name}@demo.test`, password: 'demo1234' });
    assert.equal(error, null, name);
    people[name] = client;
  }));
});

test('nunca entran más personas que plazas', async () => {
  const session = await newClass(day(2), '23:05', 5);
  const results = await Promise.all(members.map(async (m) => outcome(await people[m].rpc('book_class', { p_session: session }))));
  assert.deepEqual(tally(results), { booked: 5, waitlisted: 7 });
});

test('el límite semanal aguanta reservas simultáneas', async () => {
  const monday = day(((8 - (new Date().getUTCDay() || 7)) % 7) || 7);
  const sessions = await Promise.all(['05:05', '05:15', '05:25', '05:35', '05:45', '05:55'].map((t) => newClass(monday, t, 5)));
  const results = await Promise.all(sessions.map(async (s) => outcome(await people.atleta.rpc('book_class', { p_session: s }))));
  assert.deepEqual(tally(results), { booked: 3, plan_limit_reached: 3 });
});

test('dos administradores no pueden quitarse el rol a la vez', async () => {
  const pair = ['socio3', 'socio4'];
  const { data } = await people.admin.from('profiles').select('id, email').eq('gym_id', GYM);
  const id = (name: string) => data!.find((p) => p.email === `${name}@demo.test`)!.id as string;
  const setRole = (by: string, who: string, role: string) =>
    people[by].rpc('update_member', { p_profile: id(who), p_role: role, p_status: 'active' });
  for (let i = 0; i < 5; i++) {
    for (const name of pair) assert.equal((await setRole('admin', name, 'admin')).error, null);
    const results = await Promise.all([setRole(pair[0], pair[1], 'athlete'), setRole(pair[1], pair[0], 'athlete')]);
    assert.deepEqual(results.map((r) => r.error?.message ?? 'ok').sort(), ['not_allowed', 'ok']);
  }
  for (const name of pair) await setRole('admin', name, 'athlete');
});
