import { searchOrders, ORDER_LIST } from '../../../shared/catalog';
import { englishCues, plain } from '../../../shared/i18n/cues';
import type { OrderDef } from '../../../shared/types';
import { lang, tr } from '.';

/** Order search in the player's language: Spanish names first, then what the words mean in English. */
export function findOrders(query: string, limit: number): OrderDef[] {
  const found = searchOrders(query, limit);
  const q = plain(query).trim();
  if (lang === 'en' || !q) return found;
  // every word, in any order and without the small ones: "radiografia tobillo" is "Radiografía de tobillo derecho"
  const words = q.split(/\s+/).filter((w) => !/^(de|del|la|el|los|las|con|en|por|para)$/.test(w));
  const named = ORDER_LIST.filter((o) => words.length > 0 && words.every((w) => plain(tr(o.name)).includes(w))).sort((a, b) => Number(plain(tr(b.name)).startsWith(q)) - Number(plain(tr(a.name)).startsWith(q)));
  return [...new Set([...named, ...found, ...searchOrders(englishCues(query), limit)])].slice(0, limit);
}
