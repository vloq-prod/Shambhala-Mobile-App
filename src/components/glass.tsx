import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { PropsWithChildren } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';

// iOS 26+ Liquid Glass with a solid fallback (Android, older iOS).
const liquidGlass = isLiquidGlassAvailable();

export function Glass({
  children,
  style,
  className,
  fallback = 'rgba(250,246,242,0.97)',
  tint,
  interactive = false,
  variant = 'regular',
}: PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
  className?: string;
  /** Background used where Liquid Glass isn't available. */
  fallback?: string;
  tint?: string;
  interactive?: boolean;
  variant?: 'regular' | 'clear';
}>) {
  if (liquidGlass) {
    return (
      <GlassView
        glassEffectStyle={variant}
        tintColor={tint}
        isInteractive={interactive}
        colorScheme="light"
        style={style}
        className={className}
      >
        {children}
      </GlassView>
    );
  }
  return (
    <View style={[{ backgroundColor: fallback }, style]} className={className}>
      {children}
    </View>
  );
}

export const hasLiquidGlass = liquidGlass;
