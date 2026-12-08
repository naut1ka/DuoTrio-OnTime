import { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, spacing } from '../theme';

export default function LoadingState({ message = 'Memuat…', skeleton = false, rows = 2, style }) {
  if (skeleton) {
    return (
      <View style={[styles.skeletonWrap, style]}>
        {Array.from({ length: rows }).map((_, i) => (
          <SkeletonBlock key={i} />
        ))}
      </View>
    );
  }
  return (
    <View style={[styles.wrap, style]}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

function SkeletonBlock() {
  const opacity = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return (
    <Animated.View style={[styles.block, { opacity }]}>
      <View style={[styles.line, { width: '45%' }]} />
      <View style={[styles.line, styles.lineBig]} />
      <View style={[styles.line, { width: '70%' }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl * 2,
  },
  text: {
    marginTop: spacing.md,
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.textSecondary,
  },
  skeletonWrap: {
    gap: spacing.lg,
  },
  block: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  line: {
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.border,
  },
  lineBig: {
    height: 56,
    width: '60%',
    borderRadius: 12,
  },
});
