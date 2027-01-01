/**
 * Display-layer translation. The simulation, its cases and its tests stay in English; what a
 * person reads or hears goes through a dictionary { English: translation }.
 *
 * A key may hold `{}` placeholders ("Walking to {}"): they match any text, and what they match is
 * translated in turn. `{n}` matches a number only ("{n} y" is an age, never the Spanish "y"). A string that no entry covers stays in English, so a missing line is
 * visible but never breaks the game.
 */
export type Lang = 'en' | 'es';
export type Dictionary = Record<string, string>;
export type Translator = (text: string) => string;

interface Template {
  re: RegExp;
  parts: string[];
  /** the fixed text before the first placeholder */
  start: string;
  /** letters outside the placeholders: more = more specific */
  weight: number;
  /** few fixed letters: it may only join short labels, never cut up an unknown sentence */
  weak: boolean;
}

const CACHE_MAX = 20000;
const ANY = '([\\s\\S]*?)';
const LETTER = /\p{L}/u;
const letters = (s: string) => (s.match(/\p{L}/gu) ?? []).length;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const lowerFirst = (s: string) => (s.length > 1 && s[1] === s[1].toUpperCase() && LETTER.test(s[1]) ? s : s.charAt(0).toLowerCase() + s.slice(1));
/** words that show a capture is running English text and not a name, a number or a label */
const RUNNING = /\b(the|a|an|is|are|was|were|and|or|to|of|for|with|that|this|you|your|it|in|on|at|i|my)\b/i;
const SEPARATORS = [' · ', ' / ', ' — ', ' | ', '; ', ', ', ': '];

/** where the note at the end of "Acute appendicitis (K35.80)" starts, with its space (-1: there is none); a note may hold brackets */
function noteStart(s: string): number {
  if (!s.endsWith(')')) return -1;
  let open = 0;
  for (let i = s.length - 1; i > 0; i--) {
    if (s[i] === ')') open++;
    else if (s[i] === '(' && --open === 0) return s[i - 1] === ' ' ? i - 1 : -1;
  }
  return -1;
}

export function createTranslator(...dictionaries: Dictionary[]): Translator {
  const exact = new Map<string, string>();
  const folded = new Map<string, string>();
  const fromCaps = new Set<string>();
  const templates: Template[] = [];
  for (const dict of dictionaries) {
    for (const [en, to] of Object.entries(dict)) {
      if (/\{n?\}/.test(en)) {
        const literal = letters(en.replace(/\{n?\}/g, ''));
        if (!literal) continue;
        templates.push({
          re: new RegExp(`^${en.split(/(\{n?\})/).map((p) => (p === '{}' ? ANY : p === '{n}' ? '(\\d+)' : escapeRe(p))).join('')}$`),
          parts: to.split(/\{n?\}/),
          start: en.split(/\{n?\}/)[0],
          weight: literal,
          weak: literal < 8,
        });
      } else if (!exact.has(en)) {
        exact.set(en, to);
        // a word that is only known in capitals (LISINOPRIL on a drug label) is an ordinary word too
        const caps = en.length > 5 && en === en.toUpperCase() && to === to.toUpperCase();
        const low = en.toLowerCase();
        // "Patient" says more about "patient" than the heading "PATIENT" does
        if (!folded.has(low) || (fromCaps.has(low) && !caps)) {
          folded.set(low, caps ? to.toLowerCase() : to);
          if (caps) fromCaps.add(low);
          else fromCaps.delete(low);
        }
      }
    }
  }
  // the most specific first; between equals, the one that also knows the punctuation
  const fixed = (t: Template) => t.parts.join('').length;
  templates.sort((a, b) => b.weight - a.weight || fixed(b) - fixed(a));
  // most strings share no text with most templates: try only those whose first words could match
  const byStart = new Map<string, Template[]>();
  const open: Template[] = [];
  for (const t of templates) {
    const start = t.start.slice(0, 2);
    if (start.length < 2) open.push(t);
    else byStart.set(start, [...(byStart.get(start) ?? []), t]);
  }

  const cache = new Map<string, string>();

  function lookup(s: string): string | undefined {
    const hit = exact.get(s);
    if (hit !== undefined) return hit;
    const any = folded.get(s.toLowerCase());
    if (any === undefined) return undefined;
    // the game lower-cases or capitals some labels itself: follow it
    if (s.length > 3 && s === s.toUpperCase()) return any.toUpperCase();
    if (s === s.toLowerCase()) return lowerFirst(any);
    return s[0] === s[0].toUpperCase() ? upperFirst(any) : any;
  }

  function byTemplate(s: string, depth: number): string | undefined {
    const candidates = [...(byStart.get(s.slice(0, 2)) ?? []), ...open].sort((a, b) => b.weight - a.weight || fixed(b) - fixed(a));
    for (const t of candidates) {
      const m = t.re.exec(s);
      if (!m) continue;
      const values = m.slice(1).map((v) => (v ? run(v, depth + 1) : v));
      if (t.weak && values.some((v, i) => v === m[i + 1] && RUNNING.test(v))) continue;
      return t.parts.map((p, i) => p + (values[i] ?? '')).join('');
    }
    return undefined;
  }

  /** put a label that holds the separator itself back together: "ECG", "XR ankle", "3 views" → "ECG", "XR ankle, 3 views" */
  function join(pieces: string[], sep: string): string[] {
    for (let i = 0; i < pieces.length - 1; i++) {
      for (let n = Math.min(pieces.length, i + 4); n > i + 1; n--) {
        const label = pieces.slice(i, n).join(sep);
        if (n - i === pieces.length || lookup(label) === undefined) continue;
        pieces.splice(i, n - i, label);
        break;
      }
    }
    return pieces;
  }

  /** several known sentences or labels put together by the game */
  function byPieces(s: string, depth: number): string | undefined {
    // a label with a code or a note behind it: "Acute appendicitis (K35.80)"
    const note = noteStart(s);
    if (note > 0 && lookup(join(s.split(', '), ', ').at(-1)!) === undefined) {
      const label = s.slice(0, note);
      const head = run(label, depth + 1);
      if (head !== label) return `${head} (${run(s.slice(note + 2, -1), depth + 1)})`;
    }
    const ends = [...s.matchAll(/[.!?…]["”)]?\s+/g)].map((m) => m.index + m[0].length);
    for (const at of ends.reverse()) {
      const head = s.slice(0, at).trimEnd();
      const first = lookup(head) ?? byTemplate(head, depth + 1);
      if (first !== undefined) return `${first} ${run(s.slice(at), depth + 1)}`;
    }
    // an unknown start (its words belong to the other dictionary) with a known end
    for (const at of ends) {
      const last = lookup(s.slice(at)) ?? byTemplate(s.slice(at), depth + 1);
      if (last !== undefined) return `${s.slice(0, at).trimEnd()} ${last}`;
    }
    // "Blood pressure in both arms: <finding>": the label may be the other dictionary's
    const colon = s.indexOf(': ');
    if (colon > 0) {
      const rest = s.slice(colon + 2);
      const known = lookup(rest) ?? byTemplate(rest, depth + 1);
      if (known !== undefined) return `${run(s.slice(0, colon), depth + 1)}: ${known}`;
    }
    for (const sep of SEPARATORS) {
      if (!s.includes(sep)) continue;
      const pieces = s.split(sep);
      join(pieces, sep);
      const out = pieces.map((p) => run(p, depth + 1));
      if (out.some((p, i) => p !== pieces[i])) {
        // commas, colons and dashes are ordinary punctuation too: then every piece must be known
        const strict = sep !== ' · ' && sep !== ' | ';
        if (!strict || out.every((p, i) => p !== pieces[i] || !RUNNING.test(p))) return out.join(sep);
      }
    }
    return undefined;
  }

  function run(text: string, depth: number): string {
    if (depth > 6 || !LETTER.test(text)) return text;
    const cached = cache.get(text);
    if (cached !== undefined) return cached;
    const lead = /^\s*/.exec(text)![0];
    const tail = /\s*$/.exec(text)![0];
    const s = text.trim().replace(/\s+/g, ' ');
    let to = lookup(s) ?? byTemplate(s, depth);
    if (to === undefined) {
      // an icon or a bullet before the words: "📍 Nurses' station", "— given at +5 min"
      const mark = /^[^\p{L}\p{N}]+/u.exec(s)?.[0];
      const rest = mark?.trim() ? run(s.slice(mark.length), depth + 1) : '';
      to = mark?.trim() && rest !== s.slice(mark.length) ? mark + rest : byPieces(s, depth);
    }
    const out = to === undefined ? text : lead + to + tail;
    if (cache.size >= CACHE_MAX) cache.clear();
    cache.set(text, out);
    return out;
  }

  return (text) => run(text, 0);
}

/** keys that hold ids, codes and other values the client compares or sends back */
const VERBATIM = /^(id|kind|type|status|code|codes|tone|flag|flags|priority|decision|sex|state|location|bed|spriteId|npcId|pid|.*Id|.*Ids|.*Key|url|clip|clips|voice|model|provider|category|difficulty|driver|emotion|units|.*[dD]ispositions)$/;

/** A copy of a message with every readable string translated; ids and codes are left alone. */
export function translateMessage<T>(value: T, tr: Translator, key = ''): T {
  if (typeof value === 'string') return (VERBATIM.test(key) ? value : tr(value)) as T;
  if (Array.isArray(value)) return value.map((v) => translateMessage(v, tr, key)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = translateMessage(v, tr, k);
    return out as T;
  }
  return value;
}
