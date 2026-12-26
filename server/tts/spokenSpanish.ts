/**
 * Lines as they are said in Latin American Spanish: numbers, units and abbreviations become words
 * before the voice engine reads them.
 */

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

/** small words said without stress */
export const WEAK = new Set(
  'a al ante bajo con de del desde e el en entre hacia hasta la las le les lo los me mi mis nos o os para pero por porque pues que se si sin sobre su sus te tu tus tras u y como cuando donde aunque mientras'.split(' '),
);
