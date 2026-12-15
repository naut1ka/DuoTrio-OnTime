import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { colors, fallbackFonts, fonts } from '../theme';

export const INTRO_HAND_MS = 750;
export const INTRO_TEXT_MS = 450;
export const INTRO_HOLD_MS = 300;
export const INTRO_TOTAL_MS = INTRO_HAND_MS + INTRO_TEXT_MS + INTRO_HOLD_MS;

const FACE = 168;
const CASE = 196;
const HAND = 62;
const HAND_WIDTH = 11;

const HANDS = [
  { key: 'left', to: '-90deg' },
  { key: 'right', to: '90deg' },
  { key: 'stem', to: '180deg' },
];

function Hand({ progress, to }) {
  const rotate = progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', to] });
  return (
    <Animated.View style={[styles.handPivot, { transform: [{ rotate }] }]}>
      <View style={styles.hand} />
    </Animated.View>
  );
}

export default function IntroSplash({ fontsLoaded = false, onReady, onDone }) {
  const hands = useRef(new Animated.Value(0)).current;
  const text = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.sequence([
      Animated.timing(hands, { toValue: 1, duration: INTRO_HAND_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(text, { toValue: 1, duration: INTRO_TEXT_MS, useNativeDriver: true }),
      Animated.delay(INTRO_HOLD_MS),
    ]);
    animation.start(({ finished }) => {
      if (finished && onDone) onDone();
    });
    return () => animation.stop();
  }, []);

  const titleFont = fontsLoaded ? fonts.serif : fallbackFonts.serif;
  const bodyFont = fontsLoaded ? fonts.sans : fallbackFonts.sans;

  return (
    <View style={styles.container} onLayout={onReady} testID="intro-splash" accessibilityLabel="OnTime">
      <View style={styles.bow} />
      <View style={styles.crown} />
      <View style={styles.case}>
        <View style={styles.face}>
          {HANDS.map((h) => (
            <Hand key={h.key} progress={hands} to={h.to} />
          ))}
          <View style={styles.pin} />
        </View>
      </View>
      <Animated.Text style={[styles.title, { fontFamily: titleFont, opacity: text }]}>OnTime</Animated.Text>
      <Animated.Text style={[styles.tagline, { fontFamily: bodyFont, opacity: text }]}>Tahu kapan harus berangkat.</Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  bow: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 9,
    borderColor: colors.primary,
    marginBottom: -12,
  },
  crown: {
    width: 26,
    height: 22,
    borderRadius: 8,
    backgroundColor: colors.primary,
    marginBottom: -6,
  },
  case: {
    width: CASE,
    height: CASE,
    borderRadius: CASE / 2,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  face: {
    width: FACE,
    height: FACE,
    borderRadius: FACE / 2,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handPivot: {
    position: 'absolute',
    width: HAND_WIDTH,
    height: HAND * 2,
    alignItems: 'center',
  },
  hand: {
    width: HAND_WIDTH,
    height: HAND,
    borderRadius: HAND_WIDTH / 2,
    backgroundColor: colors.text,
  },
  pin: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.accent,
  },
  title: {
    marginTop: 32,
    fontSize: 40,
    color: colors.text,
  },
  tagline: {
    marginTop: 8,
    fontSize: 18,
    color: colors.textSecondary,
  },
});
