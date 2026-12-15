import { Platform } from 'react-native';

export const palette = {
  ink: '#2E2116',
  brown: '#7A4A26',
  gold: '#C9A46A',
  sand: '#E3CFA6',
  parchment: '#F3E9D6',
  paper: '#FBF6EC',
  rust: '#8C2F14',
  sea: '#36566A',
};

export const colors = {
  background: palette.parchment,
  surface: palette.paper,
  border: palette.sand,
  text: palette.ink,
  textSecondary: '#6B5440',
  placeholder: '#7E6A55',
  primary: palette.brown,
  primaryPressed: '#5E3818',
  onPrimary: palette.paper,
  accent: palette.gold,
  info: palette.sea,
  infoBg: '#DCE4E2',
  infoPressed: '#C9D5D2',
  danger: palette.rust,
  dangerBg: '#F6DECF',
  dangerPressed: '#EFCBB6',
  overlay: 'rgba(46, 33, 22, 0.55)',
};

export const iconStroke = 1.75;

export const radius = {
  card: 18,
  button: 14,
  pill: 999,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const fonts = {
  display: 'IMFellEnglishSC_400Regular',
  serif: 'Fraunces_700Bold',
  serifRegular: 'Fraunces_400Regular',
  sans: 'AlegreyaSans_400Regular',
  sansMedium: 'AlegreyaSans_500Medium',
  sansBold: 'AlegreyaSans_700Bold',
};

export const fallbackFonts = {
  display: Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' }),
  serif: Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' }),
  sans: Platform.select({ ios: 'System', android: 'sans-serif', default: 'sans-serif' }),
};

export const shadow = Platform.select({
  ios: {
    shadowColor: palette.ink,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  android: { elevation: 2 },
  default: {},
});

export const type = {
  screenTitle: { fontFamily: fonts.serif, fontSize: 28, color: colors.text },
  sectionTitle: { fontFamily: fonts.serif, fontSize: 20, color: colors.text },
  body: { fontFamily: fonts.sans, fontSize: 17, color: colors.text },
  bodySecondary: { fontFamily: fonts.sans, fontSize: 16, color: colors.textSecondary },
  label: { fontFamily: fonts.display, fontSize: 16, color: colors.textSecondary },
  name: { fontFamily: fonts.display, fontSize: 20, color: colors.text },
  small: { fontFamily: fonts.sans, fontSize: 14, color: colors.textSecondary },
  bigClock: {
    fontFamily: fonts.serif,
    fontSize: 88,
    lineHeight: 96,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
};

export const navigationTheme = {
  dark: false,
  colors: {
    primary: colors.primary,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    notification: colors.danger,
  },
  fonts: {
    regular: { fontFamily: fonts.sans, fontWeight: '400' },
    medium: { fontFamily: fonts.sansMedium, fontWeight: '500' },
    bold: { fontFamily: fonts.sansBold, fontWeight: '700' },
    heavy: { fontFamily: fonts.serif, fontWeight: '700' },
  },
};

export const stackScreenOptions = {
  headerStyle: { backgroundColor: colors.background },
  headerShadowVisible: false,
  headerTintColor: colors.primary,
  headerTitleStyle: { fontFamily: fonts.serif, fontSize: 20, color: colors.text },
  headerBackButtonDisplayMode: 'minimal',
  contentStyle: { backgroundColor: colors.background },
};
