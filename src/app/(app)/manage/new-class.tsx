import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ClassTypePicker, CoachPicker } from '@/components/pickers';
import { Button, ErrorNotice, Field, Screen, styles } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { parseDate, parseInteger, parseTime, shortDate, today } from '@/lib/format';
import { api, useAction } from '@/lib/queries';

export default function NewClass() {
  const now = today(useGym().timezone);
  const [type, setType] = useState<string | null>(null);
  const [coach, setCoach] = useState<string | null>(null);
  const [day, setDay] = useState(shortDate(now));
  const [time, setTime] = useState('');
  const [duration, setDuration] = useState('60');
  const [capacity, setCapacity] = useState('12');
  const create = useAction(api.createSession);

  const values = { day: parseDate(day), time: parseTime(time), duration: parseInteger(duration), capacity: parseInteger(capacity) };
  return (
    <Screen>
      <ClassTypePicker value={type} onChange={setType} />
      <View style={styles.fields}>
        <Field label="Día (día/mes/año)" value={day} onChangeText={setDay} />
        <Field label="Hora" value={time} onChangeText={setTime} placeholder="18:00" />
      </View>
      <View style={styles.fields}>
        <Field label="Duración (min)" value={duration} onChangeText={setDuration} inputMode="numeric" />
        <Field label="Plazas" value={capacity} onChangeText={setCapacity} inputMode="numeric" />
      </View>
      <CoachPicker value={coach} onChange={setCoach} />
      <ErrorNotice error={create.error} />
      <Button title="Crear clase" busy={create.isPending}
        disabled={!type || !values.day || !values.time || !values.duration || !values.capacity}
        onPress={() => create.mutate({
          p_class_type: type!, p_day: values.day!, p_time: values.time!, p_duration: values.duration!,
          p_capacity: values.capacity!, p_coach: coach ?? undefined,
        }, { onSuccess: (id) => router.replace({ pathname: '/class/[id]', params: { id } }) })} />
    </Screen>
  );
}
