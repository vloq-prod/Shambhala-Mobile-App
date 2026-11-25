import { Image } from 'expo-image';
import { Redirect, router, useFocusEffect } from 'expo-router';

import { SwipeGetStarted } from '@/components/swipe-get-started';
import { useAppSelector } from '@/store';
import { IS_DEMO } from '@/lib/demo';
import { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  type ImageSourcePropType,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

const interiors = [
  {
    source: require('@/assets/background-imgs/collov-home-design--aDGbdTsBZg-unsplash.jpg'),
    label: 'A thoughtfully designed modular kitchen',
  },
  {
    source: require('@/assets/background-imgs/aranprime-KbytCpI1i5I-unsplash.jpg'),
    label: 'Warm wood finishes and a comfortable living space',
  },
  {
    source: require('@/assets/background-imgs/roberto-nickson-rEJxpBskj3Q-unsplash.jpg'),
    label: 'A beautifully furnished contemporary home',
  },
  {
    source: require('@/assets/background-imgs/spacejoy-IH7wPsjwomc-unsplash.jpg'),
    label: 'Furniture designed around everyday living',
  },
  {
    source: require('@/assets/background-imgs/bilal-mansuri-yf8X5_FkIUY-unsplash.jpg'),
    label: 'Considered details in a modern interior',
  },
] satisfies { source: ImageSourcePropType; label: string }[];

function WelcomeGradient() {
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id="welcome-shade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#000000" stopOpacity="0.2" />
          <Stop offset="0.28" stopColor="#000000" stopOpacity="0" />
          <Stop offset="0.46" stopColor="#000000" stopOpacity="0.12" />
          <Stop offset="0.65" stopColor="#000000" stopOpacity="0.88" />
          <Stop offset="0.8" stopColor="#000000" stopOpacity="1" />
          <Stop offset="1" stopColor="#000000" stopOpacity="1" />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#welcome-shade)" />
    </Svg>
  );
}

export default function WelcomeScreen() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const signedIn = useAppSelector((state) => Boolean(state.auth.token));
  const [activeImage, setActiveImage] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isAppActive, setIsAppActive] = useState(AppState.currentState === 'active');
  const compact = height < 740;

  const changeImage = useCallback((direction: number) => {
    setActiveImage((index) => (index + direction + interiors.length) % interiors.length);
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setIsAppActive(state === 'active');
    });
    return () => subscription.remove();
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (isDragging || !isAppActive) return;
      const timer = setTimeout(() => setActiveImage((activeImage + 1) % interiors.length), 5000);
      return () => clearTimeout(timer);
    }, [activeImage, isDragging, isAppActive]),
  );

  const imageSwipe = usePanGesture({
    activeOffsetX: [-15, 15],
    failOffsetY: [-20, 20],
    onBegin: () => {
      'worklet';
      scheduleOnRN(setIsDragging, true);
    },
    onDeactivate: (event) => {
      'worklet';
      if (
        !event.canceled &&
        Math.abs(event.translationX) > 45 &&
        Math.abs(event.translationX) > Math.abs(event.translationY)
      ) {
        scheduleOnRN(changeImage, event.translationX < 0 ? 1 : -1);
      }
    },
    onFinalize: () => {
      'worklet';
      scheduleOnRN(setIsDragging, false);
    },
  });

  // A session restored on launch skips the welcome screen.
  if (signedIn || IS_DEMO) return <Redirect href="/home" />;

  return (
    <View className="flex-1 bg-black">
      <GestureDetector gesture={imageSwipe}>
        <View style={StyleSheet.absoluteFill}>
          <Image
            source={interiors[activeImage].source}
            accessibilityLabel={interiors[activeImage].label}
            contentFit="cover"
            contentPosition={{ top: '70%', left: '50%' }}
            transition={{ effect: 'cross-dissolve', duration: reducedMotion ? 0 : 800 }}
            style={{ width, height }}
          />
        </View>
      </GestureDetector>
      <WelcomeGradient />

      <View pointerEvents="box-none" className="flex-1 justify-end">
        <View
          pointerEvents="box-none"
          style={{
            paddingTop: 28,
            paddingBottom: Math.max(insets.bottom, 20) + 10,
          }}
        >
          <Animated.View
            entering={reducedMotion ? undefined : FadeInDown.duration(650).delay(100)}
            className="mx-auto w-full max-w-[520px] px-7"
          >
            <Image
              source={require('@/assets/expo.icon/Shambhala-Logo.avif')}
              accessibilityLabel="Shambhala"
              contentFit="contain"
              contentPosition="left"
              style={{ width: 182, height: 52, marginBottom: 20 }}
            />

            <View className="mb-4 flex-row items-center" accessibilityLabel="Interior gallery">
              {interiors.map((item, index) => (
                <Pressable
                  key={item.label}
                  accessibilityRole="button"
                  accessibilityLabel={`Show photo ${index + 1} of ${interiors.length}: ${item.label}`}
                  accessibilityState={{ selected: index === activeImage }}
                  hitSlop={4}
                  onPress={() => {
                    setActiveImage(index);
                  }}
                  className="mr-1 min-h-7 min-w-6 items-center justify-center"
                >
                  <View
                    className={
                      index === activeImage
                        ? 'h-[5px] w-7 rounded-full bg-secondary'
                        : 'h-[5px] w-[5px] rounded-full bg-white/40'
                    }
                  />
                </Pressable>
              ))}
            </View>

            <Text
              accessibilityRole="header"
              className={`font-sora-semibold tracking-[-1.1px] text-foreground ${compact ? 'text-[29px] leading-[37px]' : 'text-[33px] leading-[42px]'}`}
            >
              Designed by <Text className="text-secondary">minds,</Text> manufactured by machines...
            </Text>
            <View className="mt-7">
              <SwipeGetStarted onComplete={() => router.push('/sign-in')} />
            </View>
          </Animated.View>
        </View>
      </View>
    </View>
  );
}
