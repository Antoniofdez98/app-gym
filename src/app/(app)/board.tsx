import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GymLogo } from '@/components/brand';
import { Timer } from '@/components/icons';
import { TimerPanel } from '@/components/timer';
import { Button, Empty, QueryState, styles, Txt } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { usePageTitle } from '@/lib/page-title';
import { toWod } from '@/lib/planner/generate';
import { useWod, useWorkoutPlan } from '@/lib/queries';
import { DarkContext, useColors, wideLayout } from '@/theme';

/** El entrenamiento en grande, para la tele del box o para tenerlo a la vista. */
export default function BoardScreen() {
  // Siempre oscura: en una tele, el blanco deslumbra y se lee peor de lejos.
  return <DarkContext value><BoardView /></DarkContext>;
}

function BoardView() {
  const params = useLocalSearchParams<{ wod?: string; plan?: string; day?: string }>();
  const wod = useWod(params.wod);
  const plan = useWorkoutPlan(params.plan);
  const gym = useGym();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [timing, setTiming] = useState(false);

  const session = plan.data?.sessions[Number(params.day ?? 0)];
  const shown = params.wod ? wod.data : session && toWod(plan.data!.options, session);
  const query = params.wod ? wod : plan;
  const asked = !!(params.wod || params.plan);
  usePageTitle('Pizarra');
  const wide = width >= wideLayout;
  const title = shown && <Txt variant="display" style={wide && { flex: 1, fontSize: 72, lineHeight: 72 }}>{shown.title}</Txt>;
  return (
    <View role="main" style={{
      flex: 1, backgroundColor: colors.background, gap: 12, padding: 16,
      paddingTop: insets.top + 16, paddingLeft: insets.left + 16, paddingRight: insets.right + 16,
    }}>
      <StatusBar style="light" />
      <View style={styles.between}>
        <GymLogo gym={gym} height={wide ? 72 : 40} maxWidth={wide ? undefined : 80} />
        {wide && title}
        <View style={[styles.wrap, { flexShrink: 1, justifyContent: 'flex-end', marginLeft: 'auto' }]}>
          {shown && !timing && <Button small kind="secondary" icon={Timer} title="Cronómetro" onPress={() => setTiming(true)} />}
          <Button small kind="secondary" title="Cerrar" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </View>
      </View>
      {/* En el móvil no cabe junto al logo y los botones. */}
      {!wide && title}
      {asked && <QueryState query={query} />}
      {(!asked || (!query.isPending && !query.error)) && !shown && (
        <Empty>No hay ningún entrenamiento que mostrar. Abre la pizarra desde un entrenamiento o un planning.</Empty>
      )}
      {shown && timing && <TimerPanel text={shown.description} strip onClose={() => setTiming(false)} />}
      {/* La clave vuelve a ajustar el tamaño si cambia la pantalla o el texto. */}
      {shown && <Board key={`${width}x${height}${timing}${shown.description}`} text={shown.description} width={width} />}
    </View>
  );
}

/** «FUERZA (20 min)» */
const HEADING = /^[^\n(]+ \(\d+ min\)\n/;

function Board({ text, width }: { text: string; width: number }) {
  // En web, cerrar antes de que se active daría un error sin importancia.
  useKeepAwake(undefined, { suppressDeactivateWarnings: true });
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const wide = width >= wideLayout;
  const [size, setSize] = useState(wide ? 72 : 20);
  const [room, setRoom] = useState(0);
  const [needed, setNeeded] = useState(0);
  // En pantallas anchas se reduce la letra hasta que cabe todo sin desplazarse.
  if (wide && room && needed > room && size > 16) {
    setNeeded(0);
    setSize(size * 0.93);
  }
  // Los plannings vienen por bloques con su título; un WOD escrito a mano se deja en una sola tarjeta.
  const parts = text.split(/\n{2,}/);
  const cards = parts.some((part) => HEADING.test(part)) ? parts : [text];
  const line = { fontSize: size, lineHeight: size * 1.35 };
  return (
    // Sin botones dentro, el teclado solo puede desplazarla si se llega a ella con el tabulador.
    <ScrollView tabIndex={0} onLayout={(e) => setRoom(e.nativeEvent.layout.height)} onContentSizeChange={(_, h) => setNeeded(h)}
      contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingBottom: insets.bottom }}>
      {cards.map((part, i) => {
        const lines = part.split('\n');
        const heading = HEADING.test(part) ? lines.shift() : null;
        return (
          <View key={i} style={[styles.card, { backgroundColor: colors.surface, gap: size / 4, flexGrow: 1, flexBasis: wide ? '45%' : '100%' }]}>
            {heading && <Txt variant="title" style={{ fontSize: size * 1.2, lineHeight: size * 1.4 }}>{heading}</Txt>}
            {lines.map((content, n) => (
              <Txt key={n} variant={content.startsWith('•') ? 'strong' : 'body'} style={line}>{content}</Txt>
            ))}
          </View>
        );
      })}
    </ScrollView>
  );
}
