import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { c } from '@/theme';

let show: (message: string) => void = () => {};

/** Accepts an error too, so it can be passed straight to .catch(). */
export const toast = (message: unknown) => show(message instanceof Error ? message.message : String(message));

export function ToastHost() {
  const [message, setMessage] = useState('');
  const { top } = useSafeAreaInsets();
  useEffect(() => { show = setMessage; }, []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), 3000);
    return () => clearTimeout(t);
  }, [message]);
  if (!message) return null;
  return (
    <Animated.View key={message} entering={FadeInUp.duration(180)} exiting={FadeOutUp.duration(140)}
      style={[s.toast, { top: top + 12 }]} accessibilityLiveRegion="polite" role="alert">
      <Text style={s.text}>{message}</Text>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  toast: { position: 'absolute', alignSelf: 'center', maxWidth: '90%', pointerEvents: 'none',
    backgroundColor: c.text, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 11 },
  text: { color: c.bg, fontSize: 15, fontWeight: '600' },
});
