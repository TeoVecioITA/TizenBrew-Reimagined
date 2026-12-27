import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import resources from './i18nResources.js';

try {
  const savedLanguage = localStorage.getItem('tizenbrew-language');
  if (savedLanguage && resources[savedLanguage]) InitI18next(savedLanguage);
  else
  tizen.systeminfo.getPropertyValue("LOCALE", function (locale) {
    InitI18next(locale.language.replace(/(\_.*)/g, ''));
  }, function (_) {
    InitI18next(navigator.language.replace(/(\-.*)/g, ''));
  });
} catch (e) {
  InitI18next(navigator.language.replace(/(\-.*)/g, ''));
}


function InitI18next(lng) {
  const language = resources[lng] ? lng : 'en';
  i18n
    .use(initReactI18next)
    .init({
      lng: language,
      fallbackLng: 'en',
      resources,
      debug: true,
      interpolation: {
        escapeValue: false,
      }
    });
}
export default i18n;
