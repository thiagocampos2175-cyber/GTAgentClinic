/**
 * The language of the interface. Spanish by default in this edition; ?lang=en or the language
 * button in the main menu switches (the page reloads, so every sign is drawn again).
 */
import es from '../../../shared/i18n/es.json';
import { browserDemo } from '../demo/mode';
import { createTranslator, type Lang, type Translator } from '../../../shared/i18n/translate';

const KEY = 'ac.lang';
const isLang = (v: unknown): v is Lang => v === 'en' || v === 'es';

function pick(): Lang {
  if (typeof window === 'undefined' || typeof location === 'undefined') return 'en'; // unit tests run the client's modules in Node
  const params = new URLSearchParams(location.search);
  const asked = params.get('lang');
  try {
    if (isLang(asked)) localStorage.setItem(KEY, asked);
    const saved = localStorage.getItem(KEY);
    if (isLang(saved)) return saved;
  } catch {
    // private browsing without storage
  }
  if (isLang(asked)) return asked;
  // the browser demo's people speak with recorded English voices, and ?debug=1 (the e2e scripts) reads English labels
  return browserDemo || params.has('debug') ? 'en' : 'es';
}

export const lang: Lang = pick();

/** The Spanish of this browser (es-MX, es-CO, es-ES…), for dictation and voices. */
export function spanishLocale(): string {
  const own = typeof navigator === 'undefined' ? undefined : navigator.languages?.find((l) => /^es-[a-z0-9]+$/i.test(l));
  return own ?? 'es-ES';
}

/** Translate a readable string to the interface language (English text comes back unchanged). */
export const tr: Translator = lang === 'es' ? watched(createTranslator(es)) : (s) => s;

/** ?debug=1&lang=es: window.__acUntranslated lists the English that was shown, to find missing lines */
function watched(translate: Translator): Translator {
  if (!new URLSearchParams(location.search).has('debug')) return translate;
  const missing = new Set<string>();
  (window as unknown as Record<string, unknown>).__acUntranslated = missing;
  return (s) => {
    const to = translate(s);
    if (to === s && /[a-z]{3}/i.test(s)) missing.add(s);
    return to;
  };
}

export function setLang(next: Lang) {
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // no storage: the address below still carries the choice
  }
  const url = new URL(location.href);
  url.searchParams.set('lang', next);
  location.replace(url);
}

if (typeof document !== 'undefined') document.documentElement.lang = lang;
