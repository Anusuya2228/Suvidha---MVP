import { translations } from './translations';

export function t(key, lang) {
  return translations[lang]?.[key] ?? translations['en'][key] ?? key;
}

export function getLang() {
  return localStorage.getItem('suvidha_lang') || 'en';
}

export function setLang(lang) {
  localStorage.setItem('suvidha_lang', lang);
}
