// Every file in src/lang is a language of the menu: its file name is the code, "language.name" is the name shown.
// See docs/TRANSLATING.md.
const files = import.meta.glob('../lang/*.json', { eager: true, import: 'default' });

const resources = {};
Object.keys(files).sort().forEach((path) => {
  resources[path.replace(/^.*\/|\.json$/g, '')] = { translation: files[path] };
});

// Finds the best language for a system locale: it-IT gives it, pt gives pt-BR when there is no pt.
export function matchLanguage(locale) {
  const wanted = String(locale || '').replace(/_/g, '-').toLowerCase();
  const base = wanted.split('-')[0];
  const codes = Object.keys(resources);
  const find = (matches) => codes.filter(code => matches(code.toLowerCase()))[0];
  return find(code => code === wanted) || find(code => code === base) || find(code => code.split('-')[0] === base) || 'en';
}

export default resources;
