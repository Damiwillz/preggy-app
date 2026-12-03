export const font = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extraBold: 'PlusJakartaSans_800ExtraBold',
} as const;

export const type = {
  brand: {
    fontFamily: font.extraBold,
    fontSize: 29,
    lineHeight: 36,
    fontWeight: '800' as const,
    letterSpacing: -1,
  },
  hero: {
    fontFamily: font.extraBold,
    fontSize: 35,
    lineHeight: 42,
    fontWeight: '800' as const,
    letterSpacing: -1.2,
  },
  title: {
    fontFamily: font.bold,
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '700' as const,
    letterSpacing: -0.8,
  },
  section: {
    fontFamily: font.extraBold,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '800' as const,
    letterSpacing: 1.35,
  },
  body: {
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '400' as const,
    letterSpacing: -0.1,
  },
  bodyStrong: {
    fontFamily: font.bold,
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '700' as const,
    letterSpacing: -0.25,
  },
  small: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500' as const,
    letterSpacing: -0.05,
  },
  tiny: {
    fontFamily: font.semibold,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600' as const,
    letterSpacing: 0,
  },
};
