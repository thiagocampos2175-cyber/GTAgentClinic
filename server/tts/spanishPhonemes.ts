/**
 * Latin American Spanish text → phonemes for Kokoro (seseo and yeísmo: "cabeza" is kabˈesa).
 *
 * kokoro-js can only turn English into phonemes: the eSpeak NG build it carries has English
 * alone. Spanish spelling is regular, so this file does it with rules, in the notation Kokoro was
 * trained on (eSpeak NG's es-419, checked against it in tests/spanish-voices.test.ts). Numbers,
 * units and abbreviations become words first.
 */

// ───────────────────────────── numbers and abbreviations ─────────────────────────────

const ONES = 'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve'.split(' ');
const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const HUNDREDS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

/** "uno" loses its o before a noun or "mil": un gramo, veintiún mil */
const short = (s: string) => s.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');

export function numberWords(n: number): string {
  if (n < 30) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` y ${ONES[n % 10]}` : '');
  if (n === 100) return 'cien';
  if (n < 1000) return HUNDREDS[Math.floor(n / 100)] + (n % 100 ? ` ${numberWords(n % 100)}` : '');
  if (n < 1e6) {
    const k = Math.floor(n / 1000);
    return `${k === 1 ? 'mil' : `${short(numberWords(k))} mil`}${n % 1000 ? ` ${numberWords(n % 1000)}` : ''}`;
  }
  const m = Math.floor(n / 1e6);
  return `${m === 1 ? 'un millón' : `${short(numberWords(m))} millones`}${n % 1e6 ? ` ${numberWords(n % 1e6)}` : ''}`;
}

/** "0.05" → "cero punto cero cinco": zeros after the point are read, two or fewer digits as one number */
function decimals(d: string): string {
  const zeros = /^0*/.exec(d)![0];
  const rest = d.slice(zeros.length);
  const tail = !rest ? [] : rest.length <= 2 ? [numberWords(Number(rest))] : [...rest].map((c) => ONES[Number(c)]);
  return [...[...zeros].map(() => 'cero'), ...tail].join(' ');
}

const LETTERS: Record<string, string> = {
  a: 'a', b: 'be', c: 'ce', d: 'de', e: 'e', f: 'efe', g: 'ge', h: 'hache', i: 'i', j: 'jota', k: 'ka', l: 'ele', m: 'eme', n: 'ene', ñ: 'eñe',
  o: 'o', p: 'pe', q: 'cu', r: 'erre', s: 'ese', t: 'te', u: 'u', v: 've', w: 'doble ve', x: 'equis', y: 'ye', z: 'zeta',
};
const spell = (s: string) => [...s.toLowerCase()].map((c) => LETTERS[c] ?? (/\d/.test(c) ? ONES[Number(c)] : '')).join(' ');

/** ordinary two-letter words written in capitals for emphasis: "NO se mueva" */
const SHORT_WORDS = new Set('no si sí ya me te se lo la le el tu tú su mi mí un es ay oh ah eh uf de en al va ve da di fe yo he ha ni os'.split(' '));

/** can an all-capitals word be read as a word (UCI, EPOC, TAC) or only letter by letter (ECG, RCP)? */
function readable(w: string): boolean {
  if (w.length <= 2) return SHORT_WORDS.has(w);
  if (!/[aeiouáéíóú]/.test(w)) return false;
  return /^(?:(?:[bcdfgpt][lr]|ch|ll|rr|qu|[bcdfghjklmnñpqrstvxyz])?[aeiouáéíóú]+[nslrmcdxz]?)+$/.test(w) && !/[^aeiouáéíóúlrns]{2}/.test(w.replace(/[bcdfgpt][lr]|ch|qu/g, ''));
}

const ABBREVIATIONS: [RegExp, string][] = [
  [/\bDr\.(?=\s)/g, 'doctor'],
  [/\bDra\.(?=\s)/g, 'doctora'],
  [/\bSr\.(?=\s)/g, 'señor'],
  [/\bSra\.(?=\s)/g, 'señora'],
  [/\bSrta\.(?=\s)/g, 'señorita'],
  [/\bUds?\.(?=\s|$)/g, 'usted'],
  [/(?<!\p{L})y\/o(?!\p{L})/gu, 'y o'],
  [/\bPA(?=\s)/g, 'presión arterial'],
  [/\bFC(?=\s)/g, 'frecuencia cardíaca'],
  [/\bFR(?=\s)/g, 'frecuencia respiratoria'],
  [/\bK\+/g, 'potasio'],
  [/\bNa\+/g, 'sodio'],
  [/\bS[pa]O[2₂]/gi, 'saturación de oxígeno'],
  [/\bO[2₂](?![\p{L}\d])/gu, 'oxígeno'],
  [/\bCO[2₂](?![\p{L}\d])/gu, 'ce o dos'],
  [/\blpm\b/gi, 'latidos por minuto'],
  [/\brpm\b/gi, 'respiraciones por minuto'],
  [/\bcm\b/g, 'centímetros'],
  [/\bmm\b/g, 'milímetros'],
  [/\betc\./g, 'etcétera'],
  [/\bN\.?º\s?/g, 'número '],
];

/** The words of a line as they are said: "38.5 °C, 1 g" → "treinta y ocho punto cinco grados, un gramo". */
export function spokenSpanish(text: string): string {
  let t = text.normalize('NFC');
  for (const [re, to] of ABBREVIATIONS) t = t.replace(re, to);
  return (
    t
      .replace(/(\d)\s?%/g, '$1 por ciento')
      .replace(/(\d)\s?°\s?[CF]?/g, '$1 grados')
      .replace(/(\d)\s?[-–]\s?(?=\d)/g, '$1 a ')
      .replace(/\+\s?(?=\d)/g, 'más ')
      .replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h: string, m: string) => `${numberWords(Number(h))}${m === '00' ? ' en punto' : ` ${m[0] === '0' ? 'cero ' : ''}${numberWords(Number(m))}`}`)
      .replace(/\b\d{1,3}(?:,\d{3})+\b/g, (n) => n.replace(/,/g, ''))
      .replace(/(\d+)([.,])(\d+)/g, (_, i: string, sep: string, d: string) => `${numberWords(Number(i.slice(0, 9)))} ${sep === '.' ? 'punto' : 'coma'} ${decimals(d)}`)
      .replace(/\d+/g, (n, at: number, all: string) => {
        if (n.length > 9) return ` ${spell(n)} `;
        const words = numberWords(Number(n));
        const noun = /^ ([\p{L}]+)/u.exec(all.slice(at + n.length))?.[1].toLowerCase();
        const pad = `${/[\p{L}]$/u.test(all.slice(0, at)) ? ' ' : ''}`;
        const after = /^[\p{L}]/u.test(all.slice(at + n.length)) ? ' ' : '';
        if (!/uno$/.test(words) || !noun || /^(?:y|o|a|de|por|en|con|sobre|punto|coma|es|no|que|al?)$/.test(noun)) return pad + words + after;
        return pad + (/as?$/.test(noun) && !/^d[ií]as?$/.test(noun) ? words.replace(/uno$/, 'una') : short(words)) + after;
      })
      .replace(/(?<!\p{L})[A-ZÁÉÍÓÚÑ]{2,6}(?!\p{L})/gu, (w) => (readable(w.toLowerCase()) ? w.toLowerCase() : spell(w)))
      .replace(/(?<![\p{L}\d])[B-DF-HJ-NP-TV-XZb-df-hj-np-tv-xz](?![\p{L}\d])/gu, spell)
      .replace(/(?<=\p{L})\/(?=\p{L})/gu, ' o ')
  );
}

// ───────────────────────────── spelling → sounds ─────────────────────────────

/** small words said without stress */
export const WEAK = new Set(
  'a al ante bajo con de del desde e el en entre hacia hasta la las le les lo los me mi mis nos o os para pero por porque pues que se si sin sobre su sus te tu tus tras u y como cuando donde aunque mientras'.split(' '),
);

interface Sound {
  p: string;
  /** a syllable's vowel */
  v?: boolean;
  /** this vowel carries the word's stress */
  s?: boolean;
}

const ACCENT: Record<string, string> = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };
const VOWEL = /[aeiouáéíóúü]/;
const STRONG = /[aeoáéóíú]/;

function sounds(w: string): Sound[] {
  const out: Sound[] = [];
  const n = w.length;
  for (let i = 0; i < n; i++) {
    const c = w[i];
    const next = w[i + 1] ?? '';
    const prev = w[i - 1] ?? '';
    const two = c + next;
    const push = (p: string, skip = 0) => {
      out.push({ p });
      i += skip;
    };
    if (VOWEL.test(c)) {
      const glide = (c === 'i' || c === 'u' || c === 'ü') && VOWEL.test(next) && !(out[out.length - 1]?.v && !STRONG.test(next));
      if (glide && (STRONG.test(next) || c !== next)) push(c === 'i' ? 'j' : 'w');
      else if (/[iuü]/.test(c) && STRONG.test(prev) && !/[íú]/.test(prev) && out[out.length - 1]?.v) out.push({ p: c === 'i' ? 'ɪ' : 'ʊ' });
      else out.push({ p: ACCENT[c] ?? (c === 'ü' ? 'u' : c), v: true, s: c in ACCENT });
    } else if (two === 'ch') push('ʧ', 1);
    else if (two === 'sh') push('ʃ', 1);
    else if (two === 'ph') push('f', 1);
    else if (two === 'll') push('jj', 1);
    else if (two === 'rr') push('r', 1);
    else if (c === 'q') push('k', next === 'u' ? 1 : 0);
    else if (c === 'g' && next === 'u' && /[eiéí]/.test(w[i + 2] ?? '')) push('g', 1);
    else if (c === 'g') push(/[eiéí]/.test(next) ? 'x' : 'g');
    else if (c === 'c') push(/[eiéí]/.test(next) ? 's' : 'k');
    else if (c === 'z') push('s');
    else if (c === 'h') continue;
    else if (c === 'j') push('x');
    else if (c === 'v') push('b');
    else if (c === 'ñ') push('ɲ');
    else if (c === 'x') i === 0 ? push('s') : (push('k'), out.push({ p: 's' }));
    else if (c === 'y') {
      if (VOWEL.test(next)) push('ʝ');
      else if (VOWEL.test(prev)) push('ɪ');
      else out.push({ p: 'i', v: true });
    } else if (c === 'r') push(i === 0 || /[nls]/.test(prev) ? 'r' : 'ɾ');
    else if (c === next && /[a-z]/.test(c)) continue;
    else if (/[a-z]/.test(c)) push(c);
  }
  return out;
}

/** which vowel is stressed when no accent mark says so: the last but one after a vowel, n or s; else the last */
function markStress(w: string, s: Sound[]) {
  const vowels = s.filter((x) => x.v);
  if (!vowels.length || vowels.some((x) => x.s)) return;
  const late = !/[aeiouns]$/.test(w);
  vowels[late || vowels.length === 1 ? vowels.length - 1 : vowels.length - 2].s = true;
}

function word(w: string, before: string, after: string): string {
  // México, Oaxaca, Texas: this x is a j
  const s = sounds(w.replace(/^(m[eé]|oa|te)x(?=[ia])/, '$1j'));
  if (WEAK.has(w)) for (const x of s) x.s = false;
  else markStress(w, s);
  // normalmente keeps the stress of "normal" too
  const stem = /^(\p{L}{4,})mente$/u.exec(w)?.[1];
  if (stem) {
    const inner = sounds(stem);
    markStress(stem, inner);
    const at = inner.findIndex((x) => x.s);
    if (at >= 0 && s[at]?.v) s[at].s = true;
    if (/[áéíóú]/.test(stem)) markStress('mente', s.slice(inner.length));
  }
  let out = '';
  let last = before;
  for (const [i, x] of s.entries()) {
    let p = x.p;
    const next = s[i + 1]?.p ?? '';
    // b, d and g are soft except after a pause or a nasal, and before some consonants
    if (p === 'b') p = last === '' || /[mnŋ]/.test(last) || /^[dtnsm]/.test(next) ? 'b' : 'β';
    else if (p === 'd') p = last === '' || /[nl]/.test(last) || i === s.length - 1 || next === 'w' ? 'd' : 'ð';
    else if (p === 'g') p = last === '' || /[nŋ]/.test(last) || /^[nm]/.test(next) ? 'ɡ' : 'ɣ';
    else if (p === 'n' && next === 'g') p = 'ŋ';
    else if (p === 'n' && (i === s.length - 1 ? /^[bvpm]/.test(after) : /^[bp]/.test(next))) p = 'm';
    else if (p === 'jj' && i === 0) p = 'ʝ';
    // e is open before a nasal that closes the syllable: pasjˈɛnte
    else if (p === 'e' && x.s && next === 'n' && i + 2 < s.length && !s[i + 2].v && !/^[jw]/.test(s[i + 2].p)) p = 'ɛ';
    // riˈesɣo, pɾuˈeβa, seftɾiaksˈona: a full vowel after r or l at the start of a word or after another consonant
    else if (/^[jw]$/.test(p) && /[rɾl]/.test(last) && ((i <= 2 && s[i + 1]?.s) || (i > 1 && /^[bdfgkpt]$/.test(s[i - 2].p)))) p = p === 'j' ? 'i' : 'u';
    if (p === last && i > 0 && !x.v) continue; // doscientos: one s
    out += (x.s ? 'ˈ' : '') + p;
    last = p;
  }
  return out.replace(/aɪ/g, 'I').replace(/eɪ/g, 'A').replace(/aʊ/g, 'W');
}

/** Phonemes of a line, ready for Kokoro's tokenizer. Punctuation stays: it carries the melody. */
export function spanishPhonemes(text: string): string {
  const t = spokenSpanish(text).toLowerCase().replace(/[“”«»"()[\]]/g, ' ').replace(/[–—]/g, ', ').replace(/…/g, '...').replace(/[¿¡]/g, '');
  let out = '';
  let last = '';
  const tokens = [...t.matchAll(/([\p{L}]+)|([.,;:!?]+)/gu)];
  for (const [i, m] of tokens.entries()) {
    if (m[2]) {
      out += m[2];
      last = '';
      continue;
    }
    const p = word(m[1], last, tokens[i + 1]?.[1] ?? '');
    if (!p) continue;
    out += (out ? ' ' : '') + p;
    last = p.replace(/[ˈˌ]/g, '').slice(-1);
  }
  return out;
}
