/**
 * Signs, screens and labels in the 3D world are drawn on canvases, sized for the English text.
 * This translates them as they are drawn, and narrows a longer translation to the space the
 * English words had (down to 72% of its width) so it stays on its sign.
 */
import { lang, tr } from '.';

const NARROWEST = 0.72;
/** a translation may run a little past the English width before it is narrowed */
const SLACK = 1.12;

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function installCanvasText() {
  if (lang === 'en') return;
  for (const C of [globalThis.CanvasRenderingContext2D, globalThis.OffscreenCanvasRenderingContext2D]) {
    if (!C) continue;
    const proto = C.prototype as unknown as Context;
    const { fillText, strokeText, measureText } = proto;
    const width = (ctx: Context, text: string) => {
      const to = tr(text);
      const own = measureText.call(ctx, to).width;
      if (to === text) return own;
      return Math.max(own * NARROWEST, Math.min(own, measureText.call(ctx, text).width * SLACK));
    };
    const draw = (paint: typeof fillText) =>
      function (this: Context, text: string, x: number, y: number, maxWidth?: number) {
        const to = tr(String(text));
        if (to === text) return maxWidth === undefined ? paint.call(this, text, x, y) : paint.call(this, text, x, y, maxWidth);
        const w = width(this, String(text));
        paint.call(this, to, x, y, maxWidth === undefined ? w : Math.min(maxWidth, w));
      };
    proto.fillText = draw(fillText);
    proto.strokeText = draw(strokeText);
    proto.measureText = function (this: Context, text: string) {
      const m = measureText.call(this, tr(String(text)));
      const w = width(this, String(text));
      return w === m.width ? m : new Proxy(m, { get: (t, k) => (k === 'width' ? w : Reflect.get(t, k, t)) });
    };
  }
}
