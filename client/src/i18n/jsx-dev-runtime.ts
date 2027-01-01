import * as react from 'react/jsx-dev-runtime';
import { translateProps } from './jsx';

type JsxDev = (type: unknown, props: Record<string, unknown>, ...rest: unknown[]) => unknown;

export const Fragment = react.Fragment;
export const jsxDEV: JsxDev = (type, props, ...rest) => (react as unknown as { jsxDEV: JsxDev }).jsxDEV(type, translateProps(type, props), ...rest);
