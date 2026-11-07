import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { type LayoutChangeEvent, Pressable, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Path } from 'react-native-svg';

const THUMB_SIZE = 52;
const TRACK_PADDING = 6;

interface Props {
  onComplete: () => void;
}

export function SwipeGetStarted({ onComplete }: Props) {
  const offset = useSharedValue(0);
  const dragStart = useSharedValue(0);
  const travel = useSharedValue(0);
  const completing = useSharedValue(false);

  // Returning from sign-in always presents a fresh slider.
  useFocusEffect(
    useCallback(() => {
      cancelAnimation(offset);
      offset.set(0);
      completing.set(false);
      return () => cancelAnimation(offset);
    }, [offset, completing]),
  );

  function measureTrack(event: LayoutChangeEvent) {
    travel.set(Math.max(0, event.nativeEvent.layout.width - THUMB_SIZE - TRACK_PADDING * 2));
    cancelAnimation(offset);
    offset.set(0);
    completing.set(false);
  }

  // Tap/keyboard activation is an alternative to dragging for accessibility.
  function activate() {
    if (completing.get() || travel.get() <= 0) return;
    completing.set(true);
    offset.set(
      withTiming(travel.get(), { duration: 220 }, (finished) => {
        if (finished) scheduleOnRN(onComplete);
      }),
    );
  }

  const pan = usePanGesture({
    activeOffsetX: [-8, 8],
    failOffsetY: [-12, 12],
    onBegin: () => {
      'worklet';
      if (!completing.get()) {
        cancelAnimation(offset);
        dragStart.set(offset.get());
      }
    },
    onUpdate: (event) => {
      'worklet';
      if (completing.get()) return;
      offset.set(Math.max(0, Math.min(travel.get(), dragStart.get() + event.translationX)));
    },
    onFinalize: (event) => {
      'worklet';
      if (completing.get()) return;
      if (!event.canceled && travel.get() > 0 && offset.get() >= travel.get() * 0.85) {
        completing.set(true);
        offset.set(
          withTiming(travel.get(), { duration: 160 }, (finished) => {
            if (finished) scheduleOnRN(onComplete);
          }),
        );
      } else {
        offset.set(withSpring(0, { damping: 20, stiffness: 220, overshootClamping: true }));
      }
    },
  });

  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));
  const labelStyle = useAnimatedStyle(() => {
    const progress = travel.get() > 0 ? offset.get() / travel.get() : 0;
    return { opacity: Math.max(0, 1 - progress * 1.7), transform: [{ translateX: progress * 18 }] };
  });
  const trailStyle = useAnimatedStyle(() => ({ width: offset.get() + THUMB_SIZE }));

  return (
    <Pressable
      onLayout={measureTrack}
      onPress={activate}
      onAccessibilityTap={activate}
      accessibilityRole="button"
      accessibilityLabel="Get Started"
      accessibilityHint="Slide the round handle to the right, or activate this button, to sign in."
      className="relative h-[64px] overflow-hidden rounded-full bg-secondary"
    >
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: 6,
            top: 6,
            height: 52,
            borderRadius: 26,
            backgroundColor: 'rgba(255,255,255,0.14)',
          },
          trailStyle,
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={labelStyle}
        className="absolute bottom-0 left-[64px] right-[52px] top-0 items-center justify-center"
      >
        <Text className="font-sora-semibold text-[15px] text-foreground">Get Started</Text>
      </Animated.View>
      <View
        pointerEvents="none"
        className="absolute bottom-0 right-6 top-0 flex-row items-center"
        aria-hidden
      >
        {[0.35, 0.65, 1].map((opacity) => (
          <Svg key={opacity} width={10} height={18} viewBox="0 0 10 18" style={{ opacity }}>
            <Path
              d="m2 3 5 6-5 6"
              fill="none"
              stroke="white"
              strokeWidth={1.7}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        ))}
      </View>
      <GestureDetector gesture={pan}>
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: TRACK_PADDING,
              top: TRACK_PADDING,
              width: THUMB_SIZE,
              height: THUMB_SIZE,
            },
            thumbStyle,
          ]}
          className="items-center justify-center rounded-full border border-white/20 bg-primary"
        >
          <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" aria-hidden>
            <Path
              d="M5 11V6.5A1.5 1.5 0 0 1 6.5 5h11A1.5 1.5 0 0 1 19 6.5V11M5 17v3m14-3v3M4 10a2 2 0 0 0-2 2v5h20v-5a2 2 0 0 0-4 0v2H6v-2a2 2 0 0 0-2-2Z"
              stroke="white"
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Animated.View>
      </GestureDetector>
    </Pressable>
  );
}
