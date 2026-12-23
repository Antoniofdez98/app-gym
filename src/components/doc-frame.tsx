import { Linking } from 'react-native';

import { webUrl } from '@/lib/supabase';

import { Button, Empty } from './ui';

/** En las apps no se puede enseñar una página dentro de otra: se abre en la web. */
export function DocFrame({ slug }: { slug: string; html: string; title: string }) {
  return (
    <Empty action={webUrl && <Button small title="Abrir en la web" onPress={() => Linking.openURL(`${webUrl}/panel/docs/${slug}`)} />}>
      Los documentos se leen en la web, con la misma cuenta.
    </Empty>
  );
}
