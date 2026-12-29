import { useState } from 'react';
import { View } from 'react-native';

import { DateField } from '@/components/date-field';
import {
  Button, Card, Columns, confirm, Empty, ErrorNotice, Field, IconButton, QueryState, Screen, Section, styles, toast, Txt,
} from '@/components/ui';
import { Trash } from '@/components/icons';
import { useGym } from '@/lib/auth';
import { addDays, longDay, today } from '@/lib/format';
import { api, useAction, useAnnouncements } from '@/lib/queries';

export default function News() {
  const now = today(useGym().timezone);
  const news = useAnnouncements();
  const remove = useAction(api.removeAnnouncement, { first: [['announcements']] });
  return (
    <Screen sub title="Avisos a los socios" columns onRefresh={news.refetch}>
      <Columns
        main={<PostForm />}
        aside={(
          <Section title="Publicados">
            <QueryState query={news} />
            {news.data?.length === 0 && <Empty>No hay ningún aviso a la vista.</Empty>}
            <ErrorNotice error={remove.error} />
            {news.data?.map((n) => (
              <Card key={n.id}>
                <View style={[styles.between, { alignItems: 'flex-start' }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt variant="strong">{n.title}</Txt>
                    {!!n.body && <Txt>{n.body}</Txt>}
                    <Txt variant="small" tone="muted">
                      {n.visible_until === now ? 'Se ve hasta hoy' : `Se ve hasta el ${longDay(n.visible_until).toLowerCase()}`}
                    </Txt>
                  </View>
                  <View style={{ marginTop: -10, marginRight: -10 }}>
                    <IconButton icon={Trash} tone="danger" label={`Borrar: ${n.title}`} disabled={remove.isPending}
                      onPress={() => confirm('¿Borrar este aviso?', 'Dejará de verse en la app. Lo que ya ha llegado a los móviles no se puede retirar.', 'Borrar',
                        () => remove.mutate(n.id))} />
                  </View>
                </View>
              </Card>
            ))}
          </Section>
        )} />
    </Screen>
  );
}

function PostForm() {
  const gym = useGym();
  const now = today(gym.timezone);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [until, setUntil] = useState(addDays(now, 7));
  const post = useAction(api.postAnnouncement, { first: [['announcements']] });
  const publish = () => post.mutate({ gym: gym.id, title: title.trim(), body: body.trim(), until }, {
    onSuccess: () => {
      setTitle('');
      setBody('');
      toast('Aviso publicado');
    },
  });
  return (
    <View style={styles.form}>
      <Field label="Título" value={title} onChangeText={setTitle} maxLength={80} placeholder="El viernes cerramos por festivo" />
      <Field label="Texto (opcional)" value={body} onChangeText={setBody} maxLength={1000} multiline style={{ minHeight: 120 }} />
      <DateField label="Se ve hasta" value={until} onChange={setUntil} min={now} />
      <ErrorNotice error={post.error} />
      <Button title="Publicar" busy={post.isPending} needs={{ 'el título': !!title.trim() }}
        onPress={() => confirm('¿Publicar este aviso?', 'Lo verán todos los socios y les llegará al móvil. Después no se puede cambiar, solo borrar.', 'Publicar', publish)} />
      <Txt variant="small" tone="muted">Sale arriba en «Clases». Al móvil les llega a quienes usan la app y no han apagado las novedades.</Txt>
    </View>
  );
}
