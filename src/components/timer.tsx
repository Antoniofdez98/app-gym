import { setAudioModeAsync, useAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, Vibration, View } from 'react-native';

import {
  clockText, cueBetween, DEFAULTS, digitsSize, modeLabel, readTimer, suggestTimer, timerAt, timerFields, timerValues,
  type Cue, type TimerConfig, type TimerMode, type TimerState, type TimerValues,
} from '@/lib/timer';
import { fonts, useColors, wideLayout } from '@/theme';

import { Volume, VolumeOff } from './icons';
import { Button, Field, IconButton, Segments, styles as ui, Txt } from './ui';

const MUTED_KEY = 'timer-muted';
const MODES = (Object.keys(modeLabel) as TimerMode[]).map((value) => ({ value, label: modeLabel[value] }));

/** El cronómetro entero: elegir, empezar y contar. `strip` lo deja en una franja, para la pizarra. */
export function TimerPanel({ text = '', strip = false, onClose }: { text?: string; strip?: boolean; onClose?: () => void }) {
  const [config, setConfig] = useState<TimerConfig | null>(null);
  const [first] = useState(() => suggestTimer(text));
  const [mode, setMode] = useState<TimerMode>(first.mode);
  const [values, setValues] = useState<Record<TimerMode, TimerValues>>(() => ({
    amrap: timerValues(DEFAULTS.amrap), forTime: timerValues(DEFAULTS.forTime), emom: timerValues(DEFAULTS.emom),
    tabata: timerValues(DEFAULTS.tabata), [first.mode]: timerValues(first),
  }));
  const sounds = useSounds();
  const colors = useColors();
  const ready = readTimer(mode, values[mode]);

  if (config) return <Clock config={config} sounds={sounds} strip={strip} onExit={() => setConfig(null)} />;
  return (
    <View style={strip ? [ui.card, { backgroundColor: colors.surface }] : ui.form}>
      <Segments label="Tipo de cronómetro" value={mode} onChange={setMode} options={MODES} />
      <View style={ui.fields}>
        {timerFields[mode].map(({ key, label }) => (
          <Field key={`${mode}${key}`} label={label} value={values[mode][key]} inputMode="numeric" maxLength={4} selectTextOnFocus
            onChangeText={(value) => setValues({ ...values, [mode]: { ...values[mode], [key]: value } })} />
        ))}
      </View>
      <Button title="Empezar" needs={{ 'poner unos números que valgan': !!ready }}
        onPress={() => {
          sounds.unlock();
          setConfig(ready);
        }} />
      {onClose && <Button small kind="plain" title="Quitar el cronómetro" onPress={onClose} />}
    </View>
  );
}

function Clock({ config, sounds, strip, onExit }: {
  config: TimerConfig; sounds: ReturnType<typeof useSounds>; strip: boolean; onExit: () => void;
}) {
  // En web, cerrar antes de que se active daría un error sin importancia.
  useKeepAwake(undefined, { suppressDeactivateWarnings: true });
  const colors = useColors();
  const { width, height } = useWindowDimensions();
  const [box, setBox] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(true);
  /** Hasta dónde se ha contado y cuándo fue. */
  const last = useRef({ seconds: 0, at: 0 });
  const state = timerAt(config, seconds);
  const done = state.phase === 'done';

  const tick = useEffectEvent(() => {
    const at = Date.now();
    const before = last.current.seconds;
    const next = before + Math.max(0, at - last.current.at) / 1000;
    last.current = { seconds: next, at };
    setSeconds(next);
    const cue = cueBetween(config, before, next);
    // Si la app ha estado parada, lo que tenía que sonar ya no sirve.
    if (cue && next - before < 1.5) sounds.play(cue);
  });
  useEffect(() => {
    if (!running || done) return;
    last.current.at = Date.now();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [running, done]);

  const active = state.phase === 'work';
  const [background, color] = active ? [colors.primary, colors.onPrimary] : [colors.surface, colors.text];
  const digits = clockText(state.clock);
  // Tan grande como quepa: se mira desde el otro lado de la sala.
  const size = strip
    ? Math.min(height * 0.22, width >= wideLayout ? 200 : 88)
    : Math.min(box / (digits.length * 0.6), height * 0.42);
  const status = phaseText(config, state);
  const controls = (
    <View style={[ui.row, { gap: 8, flexWrap: 'wrap', justifyContent: 'center' }]}>
      {!done && <Button small={strip} title={running ? 'Pausar' : 'Seguir'} kind={running ? 'secondary' : 'primary'} onPress={() => setRunning(!running)} />}
      <Button small={strip} kind="secondary" title={done ? 'Otra vez' : 'Terminar'} onPress={onExit} />
      <IconButton icon={sounds.muted ? VolumeOff : Volume} label={sounds.muted ? 'Activar el sonido' : 'Quitar el sonido'} onPress={sounds.toggle} />
    </View>
  );
  return (
    <View style={strip ? [ui.wrap, { alignItems: 'center', justifyContent: 'center', gap: 16 }] : ui.form}>
      <View onLayout={(e) => setBox(e.nativeEvent.layout.width - 32)}
        style={[styles.face, { backgroundColor: background, borderColor: active ? colors.primaryEdge : colors.surface }, strip ? styles.strip : { minHeight: height * 0.42 }]}>
        <Txt variant="heading" accessibilityRole="text" aria-live="polite" style={{ color }}>{status}</Txt>
        {size !== null && (
          <Txt accessibilityRole="timer" numberOfLines={1}
            style={{ color, fontFamily: fonts.display, fontSize: size, lineHeight: size * 1.02, fontVariant: ['tabular-nums'], opacity: running || done ? 1 : 0.45 }}>
            {digits}
          </Txt>
        )}
      </View>
      {controls}
    </View>
  );
}

function phaseText(config: TimerConfig, { phase, round, rounds }: TimerState) {
  if (phase === 'ready') return 'Prepárate';
  if (phase === 'done') return '¡Tiempo!';
  if (rounds > 1) return `${phase === 'rest' ? 'Descanso' : config.mode === 'tabata' ? 'Trabajo' : 'Ronda'} ${round} de ${rounds}`;
  return modeLabel[config.mode];
}

const VIBRATION: Record<Cue, number | number[]> = { tick: 80, go: 500, rest: 300, end: [0, 400, 150, 400, 150, 700] };

const restart = (player: AudioPlayer) => {
  player.seekTo(0);
  player.play();
};

/** Los pitidos y la vibración. Quitar el sonido deja la vibración. */
function useSounds() {
  const tick = useAudioPlayer(require('../../assets/sounds/tick.wav'));
  const go = useAudioPlayer(require('../../assets/sounds/go.wav'));
  const rest = useAudioPlayer(require('../../assets/sounds/rest.wav'));
  const end = useAudioPlayer(require('../../assets/sounds/end.wav'));
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTED_KEY) === '1');
  const players = { tick, go, rest, end };
  return {
    muted,
    toggle: () => {
      localStorage.setItem(MUTED_KEY, muted ? '0' : '1');
      setMuted(!muted);
    },
    play: (cue: Cue) => {
      if (Platform.OS !== 'web') Vibration.vibrate(VIBRATION[cue]);
      if (!muted) restart(players[cue]);
    },
    /** Al pulsar «Empezar»: en iPhone, la web solo puede sonar sola si antes sonó al tocar algo. */
    unlock: () => {
      if (Platform.OS === 'web') Object.values(players).forEach(silentPlay);
      // Suena con el móvil en silencio y no corta la música que haya puesta.
      else setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {});
    },
  };
}

function silentPlay(player: AudioPlayer) {
  player.muted = true;
  player.play();
  setTimeout(() => {
    player.pause();
    player.muted = false;
  }, 200);
}

const styles = StyleSheet.create({
  face: { borderRadius: 26, borderWidth: 1, padding: 16, alignItems: 'center', justifyContent: 'center' },
  strip: { flexGrow: 1, paddingVertical: 8 },
});
