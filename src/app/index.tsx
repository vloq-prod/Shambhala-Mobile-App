import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function HomeScreen() {
  const dark = useColorScheme() === 'dark';
  const [expanded, setExpanded] = useState(false);
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const colors = dark
    ? { background: '#111827', surface: '#1f2937', text: '#f8fafc', muted: '#a9b6c9' }
    : { background: '#f4f6fa', surface: '#ffffff', text: '#16243a', muted: '#5f6f86' };

  function animate() {
    const next = !expanded;
    setExpanded(next);
    scale.set(withSpring(next ? 1.12 : 1, { damping: 12, stiffness: 180 }));
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>FURNIXCRM / MOBILE</Text>
        <View style={styles.hero}>
          <Animated.View style={[styles.logo, animatedStyle]}>
            <Text style={styles.monogram}>F</Text>
          </Animated.View>
          <Text style={[styles.title, { color: colors.text }]}>
            Your workspace,\nwherever you work.
          </Text>
          <Text style={[styles.subtitle, { color: colors.muted }]}>
            Welcome to FurnixCRM. A fresh mobile foundation for your team, customers, and business.
          </Text>
        </View>
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Let’s build your CRM</Text>
          <Text style={[styles.body, { color: colors.muted }]}>
            Your app is ready for development. Customer records, sales workflows, and team tools
            will live here.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Try the logo animation"
            onPress={animate}
            style={({ pressed }) => [styles.button, { opacity: pressed ? 0.8 : 1 }]}
          >
            <Text style={styles.buttonText}>Try the animation</Text>
          </Pressable>
        </View>
        <Text style={[styles.footer, { color: colors.muted }]}>
          FurnixCRM · Built for your everyday
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { flexGrow: 1, padding: 28, gap: 32, maxWidth: 640, width: '100%', alignSelf: 'center' },
  eyebrow: { fontSize: 12, fontWeight: '700', letterSpacing: 2, color: '#697dce', marginTop: 16 },
  hero: { gap: 24, paddingVertical: 32 },
  logo: {
    width: 76,
    height: 76,
    borderRadius: 24,
    backgroundColor: '#4259c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monogram: { color: '#ffffff', fontSize: 42, fontWeight: '800' },
  title: { fontSize: 36, fontWeight: '700', letterSpacing: -1, lineHeight: 43 },
  subtitle: { fontSize: 17, lineHeight: 27 },
  card: { padding: 24, borderRadius: 24, gap: 16 },
  cardTitle: { fontSize: 21, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 24 },
  button: {
    borderRadius: 14,
    padding: 17,
    backgroundColor: '#4259c7',
    alignItems: 'center',
    marginTop: 4,
  },
  buttonText: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
  footer: { fontSize: 12, textAlign: 'center', marginTop: 'auto', paddingVertical: 16 },
});
