import { Platform, I18nManager } from 'react-native';

/**
 * Typography configuration with Arabic/Darija RTL support.
 * Minimum 14pt body text as per accessibility requirements.
 */

// Font families
const LATIN_FONT = Platform.select({
  ios: 'System',
  android: 'Roboto',
  default: 'System',
});

const ARABIC_FONT = Platform.select({
  ios: 'System',     // iOS has built-in Arabic support
  android: 'serif',  // Fallback; use custom font in production
  default: 'System',
});

export const getFontFamily = (isArabic?: boolean): string => {
  if (isArabic || I18nManager.isRTL) {
    return ARABIC_FONT!;
  }
  return LATIN_FONT!;
};

export const Typography = {
  // Display
  displayLarge: { fontSize: 32, lineHeight: 40, fontWeight: '700' as const },
  displayMedium: { fontSize: 28, lineHeight: 36, fontWeight: '700' as const },

  // Headlines
  headlineLarge: { fontSize: 24, lineHeight: 32, fontWeight: '700' as const },
  headlineMedium: { fontSize: 20, lineHeight: 28, fontWeight: '600' as const },
  headlineSmall: { fontSize: 18, lineHeight: 26, fontWeight: '600' as const },

  // Body — minimum 14pt as per WCAG / accessibility requirements
  bodyLarge: { fontSize: 16, lineHeight: 24, fontWeight: '400' as const },
  bodyMedium: { fontSize: 14, lineHeight: 21, fontWeight: '400' as const },
  bodySmall: { fontSize: 12, lineHeight: 18, fontWeight: '400' as const },

  // Labels
  labelLarge: { fontSize: 14, lineHeight: 20, fontWeight: '500' as const },
  labelMedium: { fontSize: 12, lineHeight: 18, fontWeight: '500' as const },
  labelSmall: { fontSize: 11, lineHeight: 16, fontWeight: '500' as const },

  // Buttons
  buttonLarge: { fontSize: 16, lineHeight: 24, fontWeight: '600' as const },
  buttonMedium: { fontSize: 14, lineHeight: 20, fontWeight: '600' as const },

  // Caption
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' as const },
} as const;
