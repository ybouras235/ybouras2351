import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { I18nManager } from 'react-native';
import { getLocales } from 'react-native-localize';

import fr from './translations/fr.json';
import ar from './translations/ar.json';
import ary from './translations/ary.json';

export type SupportedLocale = 'fr' | 'ar' | 'ary';

const RTL_LOCALES: SupportedLocale[] = ['ar', 'ary'];

export function isRTLLocale(locale: SupportedLocale): boolean {
  return RTL_LOCALES.includes(locale);
}

/** Detect device language and map to supported locale. */
function detectDeviceLocale(): SupportedLocale {
  try {
    const [locale] = getLocales();
    const tag = locale.languageTag.toLowerCase();
    if (tag.startsWith('ar')) return 'ar';
    return 'fr';
  } catch {
    return 'fr';
  }
}

/** Switch app language with RTL support. Requires app restart for RTL change. */
export async function switchLanguage(locale: SupportedLocale): Promise<boolean> {
  await i18n.changeLanguage(locale);
  const shouldBeRTL = isRTLLocale(locale);
  const needsRestart = I18nManager.isRTL !== shouldBeRTL;

  if (needsRestart) {
    I18nManager.allowRTL(shouldBeRTL);
    I18nManager.forceRTL(shouldBeRTL);
  }

  return needsRestart; // Caller should restart app if true
}

i18n.use(initReactI18next).init({
  resources: {
    fr: { translation: fr },
    ar: { translation: ar },
    ary: { translation: ary },
  },
  lng: detectDeviceLocale(),
  fallbackLng: 'fr',
  interpolation: { escapeValue: false },
  compatibilityJSON: 'v4',
});

export default i18n;
