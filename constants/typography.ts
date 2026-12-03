import { Platform } from 'react-native';

const displayFamily = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia',
});

const bodyFamily = Platform.select({
  ios: 'Avenir Next',
  android: 'sans-serif',
  default: 'System',
});

export const type = {
  brand: {
    fontFamily: displayFamily,
    fontSize: 30,
    lineHeight: 38,
    fontWeight: '700' as const,
    letterSpacing: -0.7,
  },
  hero: {
    fontFamily: displayFamily,
    fontSize: 35,
    lineHeight: 43,
    fontWeight: '700' as const,
    letterSpacing: -0.9,
  },
  title: {
    fontFamily: displayFamily,
    fontSize: 27,
    lineHeight: 35,
    fontWeight: '700' as const,
    letterSpacing: -0.55,
  },
  section: {
    fontFamily: bodyFamily,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '700' as const,
    letterSpacing: 1.7,
  },
  body: {
    fontFamily: bodyFamily,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '500' as const,
    letterSpacing: 0.05,
  },
  bodyStrong: {
    fontFamily: bodyFamily,
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '700' as const,
    letterSpacing: -0.05,
  },
  small: {
    fontFamily: bodyFamily,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600' as const,
    letterSpacing: 0.05,
  },
  tiny: {
    fontFamily: bodyFamily,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700' as const,
    letterSpacing: 0.15,
  },
};
