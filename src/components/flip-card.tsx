import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

/** Bump `nudge` to make a locked card tilt and fall back. */
export function FlipCard({ front, back, showBack, nudge = 0 }: {
  front: ReactNode; back: ReactNode; showBack: boolean; nudge?: number;
}) {
  const angle = useSharedValue(showBack ? 180 : 0);
  const lastNudge = useRef(nudge);

  useEffect(() => {
    angle.value = withTiming(showBack ? 180 : 0, { duration: 480, easing: Easing.inOut(Easing.cubic) });
  }, [showBack, angle]);
  useEffect(() => {
    if (nudge === lastNudge.current) return;
    lastNudge.current = nudge;
    angle.value = withSequence(withTiming(24, { duration: 130 }), withSpring(0, { damping: 9, stiffness: 190 }));
  }, [nudge, angle]);

  // Swapping opacity at 90° as well, because Android can ignore backfaceVisibility.
  const frontStyle = useAnimatedStyle(() => ({
    opacity: angle.value < 90 ? 1 : 0,
    transform: [{ perspective: 1200 }, { rotateY: `${angle.value}deg` }],
  }));
  const backStyle = useAnimatedStyle(() => ({
    opacity: angle.value < 90 ? 0 : 1,
    transform: [{ perspective: 1200 }, { rotateY: `${angle.value - 180}deg` }],
  }));

  return (
    <View style={{ flex: 1 }}>
      <Animated.View style={[s.face, frontStyle, { pointerEvents: showBack ? 'none' : 'auto' }]} aria-hidden={showBack}>
        {front}
      </Animated.View>
      <Animated.View style={[s.face, backStyle, { pointerEvents: showBack ? 'auto' : 'none' }]} aria-hidden={!showBack}>
        {back}
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  face: { ...StyleSheet.absoluteFill, backfaceVisibility: 'hidden', borderRadius: 24, overflow: 'hidden' },
});
