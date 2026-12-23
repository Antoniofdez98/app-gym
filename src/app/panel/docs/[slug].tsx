import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DocFrame } from '@/components/doc-frame';
import { ArrowLeft } from '@/components/icons';
import { Empty, IconButton, QueryState, Txt } from '@/components/ui';
import { ago } from '@/lib/platform';
import { usePlatformDoc } from '@/lib/queries';
import { useColors } from '@/theme';

export default function Doc() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const doc = usePlatformDoc(slug);
  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderBottomWidth: 1, borderColor: colors.border }}>
        <IconButton icon={ArrowLeft} label="Volver a la documentación" onPress={() => router.navigate('/panel/docs')} />
        <View style={{ flex: 1 }}>
          <Txt variant="strong" numberOfLines={1}>{doc.data?.title ?? 'Documento'}</Txt>
          {doc.data && <Txt variant="small" tone="muted">{`Actualizado ${ago(doc.data.updated_at)}`}</Txt>}
        </View>
      </View>
      {doc.data
        ? <DocFrame slug={slug} title={doc.data.title} html={doc.data.html} />
        : <View style={{ padding: 20 }}>{doc.data === null ? <Empty>Este documento ya no existe.</Empty> : <QueryState query={doc} />}</View>}
    </View>
  );
}
