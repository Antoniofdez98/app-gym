import { useEffect, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Alert, Modal, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '@/theme';

import { Check } from './icons';
import { Button, Txt } from './ui';

type Question = { title: string; message: string; action: string; onConfirm: () => void };

function createStore<T>() {
  let value: T | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next: T | null) => {
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

const question = createStore<Question>();
const message = createStore<{ text: string }>();

/** Pide confirmación. En el móvil, con el aviso del sistema; en web, `Alert.alert` no hace nada. */
export function confirm(title: string, text: string, action: string, onConfirm: () => void) {
  if (Platform.OS === 'web') {
    question.set({ title, message: text, action, onConfirm });
    return;
  }
  Alert.alert(title, text, [
    { text: 'Volver', style: 'cancel' },
    { text: action, style: 'destructive', onPress: onConfirm },
  ]);
}

/** Dice que algo ha salido bien, sin interrumpir. */
export function toast(text: string) {
  message.set({ text });
  if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(text);
}

/** Va una sola vez, en la raíz: pinta lo que piden `confirm` y `toast`. */
export function FeedbackHost() {
  return (
    <>
      <QuestionDialog />
      <Toast />
    </>
  );
}

function QuestionDialog() {
  const colors = useColors();
  const asked = useSyncExternalStore(question.subscribe, question.get, question.get);
  const close = () => question.set(null);
  if (!asked) return null;
  return (
    <Modal transparent animationType="fade" onRequestClose={close} aria-label={asked.title}>
      <View style={styles.backdrop}>
        <View style={[styles.dialog, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <Txt variant="title">{asked.title}</Txt>
          <Txt tone="muted">{asked.message}</Txt>
          <View style={{ gap: 8, marginTop: 8 }}>
            <Button kind="danger" title={asked.action} onPress={() => { close(); asked.onConfirm(); }} />
            <Button kind="secondary" title="Volver" onPress={close} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Toast() {
  const colors = useColors();
  const { bottom } = useSafeAreaInsets();
  const shown = useSyncExternalStore(message.subscribe, message.get, message.get);
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => message.set(null), 4000);
    return () => clearTimeout(timer);
  }, [shown]);
  return (
    // La zona está siempre: los lectores de pantalla solo leen los cambios de algo que ya existía.
    <View aria-live="polite" style={[styles.toastArea, { bottom: bottom + 84, pointerEvents: 'none' }]}>
      {shown && (
        <View style={[styles.toast, { backgroundColor: colors.primary }]}>
          <Check color={colors.onPrimary} size={19} />
          <Txt variant="small" style={{ color: colors.onPrimary, flexShrink: 1 }}>{shown.text}</Txt>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.55)' },
  dialog: { borderWidth: 1, width: '100%', maxWidth: 420, borderRadius: 26, padding: 22, gap: 10 },
  toastArea: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 13, maxWidth: 460 },
});
