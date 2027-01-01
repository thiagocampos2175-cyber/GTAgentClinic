/**
 * Translates what React puts on the page, so components keep their plain English text.
 * Vite compiles JSX to the runtime in this folder (vite.config.ts); it hands every element on to
 * React with its text and its readable attributes translated.
 */
import { Children, Fragment } from 'react';
import { lang, tr } from '.';

const ATTRIBUTES = ['title', 'placeholder', 'aria-label', 'aria-description', 'aria-roledescription', 'alt', 'label'];
type Props = Record<string, unknown>;

const isText = (c: unknown): c is string | number => typeof c === 'string' || typeof c === 'number';

/** Neighbouring pieces of text ("Bed ", 4, " is free") are one sentence: translated together, in the first one's place. */
export function translateChildren(children: unknown[]): unknown[] {
  const out = [...children];
  for (let i = 0; i < out.length; i++) {
    if (!isText(out[i])) continue;
    let end = i + 1;
    // false, null and undefined draw nothing: they don't end the sentence
    while (end < out.length && (isText(out[end]) || out[end] == null || typeof out[end] === 'boolean')) end++;
    const run = out.slice(i, end).map((c) => (isText(c) ? String(c) : ''));
    const joined = run.join('');
    const whole = tr(joined);
    if (whole !== joined) {
      out[i] = whole;
      for (let k = i + 1; k < end; k++) out[k] = null;
    } else {
      for (let k = i; k < end; k++) if (typeof out[k] === 'string') out[k] = tr(out[k] as string);
    }
    i = end - 1;
  }
  return out;
}

export function translateProps(type: unknown, props: Props): Props {
  if (lang === 'en' || !(typeof type === 'string' || type === Fragment) || type === 'style' || type === 'script') return props;
  let next: Props | null = null;
  if (typeof type === 'string') {
    for (const a of ATTRIBUTES) {
      const v = props[a];
      if (typeof v !== 'string' || !v) continue;
      const to = tr(v);
      if (to !== v) (next ??= { ...props })[a] = to;
    }
  }
  const { children } = props;
  if (isText(children) || Array.isArray(children)) {
    const list = Array.isArray(children) ? children : [children];
    if (list.some(isText)) {
      const to = translateChildren(list);
      if (to.some((c, i) => c !== list[i])) {
        next ??= { ...props };
        // an <option> without a value sends its text: keep the English one the game knows
        if (type === 'option' && props.value === undefined) next.value = Children.toArray(children as never).join('');
        next.children = Array.isArray(children) ? to : to[0];
      }
    }
  }
  return next ?? props;
}
