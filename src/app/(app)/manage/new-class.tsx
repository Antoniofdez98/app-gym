import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DateField } from '@/components/date-field';
import { ClassTypePicker, CoachPicker } from '@/components/pickers';
import { Button, ErrorNotice, Field, Screen, styles, toast } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { parseInteger, parseTime, today } from '@/lib/format';
import { api, useAction } from '@/lib/queries';

export default function NewClass() {
  const now = today(useGym().timezone);
  const [type, setType] = useState<string | null>(null);
  const [coach, setCoach] = useState<string | null>(null);
  const [day, setDay] = useState(now);
  const [time, setTime] = useState('');
  const [duration, setDuration] = useState('60');
  const [capacity, setCapacity] = useState('12');
  const create = useAction(api.createSession);

  const values = { time: parseTime(time), duration: parseInteger(duration), capacity: parseInteger(capacity) };
  return (
    <Screen sub title="Clase suelta" footer={(
      <Button title="Crear clase" busy={create.isPending}
        needs={{ 'la actividad': !!type, 'la hora': !!values.time, 'la duración': !!values.duration, 'las plazas': !!values.capacity }}
        onPress={() => create.mutate({
          p_class_type: type!, p_day: day, p_time: values.time!, p_duration: values.duration!,
          p_capacity: values.capacity!, p_coach: coach ?? undefined,
        }, { onSuccess: (id) => { toast('Clase creada'); router.replace({ pathname: '/class/[id]', params: { id } }); } })} />
    )}>
      <ClassTypePicker value={type} onChange={setType} />
      <View style={styles.fields}>
        <DateField label="Día" value={day} onChange={setDay} min={now} />
        <Field label="Hora" value={time} onChangeText={setTime} placeholder="18:00"
          error={!!time.trim() && !values.time && 'Escríbela así: 18:00'} />
      </View>
      <View style={styles.fields}>
        <Field label="Duración (min)" value={duration} onChangeText={setDuration} inputMode="numeric" />
        <Field label="Plazas" value={capacity} onChangeText={setCapacity} inputMode="numeric" />
      </View>
      <CoachPicker value={coach} onChange={setCoach} />
      <ErrorNotice error={create.error} />
    </Screen>
  );
}
