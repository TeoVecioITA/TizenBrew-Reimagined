import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import resources, { matchLanguage } from './i18nResources.js';

try {
  const savedLanguage = localStorage.getItem('tizenbrew-language');
  if (savedLanguage && resources[savedLanguage]) InitI18next(savedLanguage);
  else
  tizen.systeminfo.getPropertyValue("LOCALE", function (locale) {
    InitI18next(locale.language);
  }, function (_) {
    InitI18next(navigator.language);
  });
} catch (e) {
  InitI18next(navigator.language);
}


function InitI18next(lng) {
  i18n
    .use(initReactI18next)
    .init({
      lng: matchLanguage(lng),
      fallbackLng: 'en',
      resources,
      debug: true,
      interpolation: {
        escapeValue: false,
      }
    });
}
export default i18n;
