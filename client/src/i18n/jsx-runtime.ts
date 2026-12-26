import type { ElementType, Key } from 'react';
import * as react from 'react/jsx-runtime';
import { translateProps } from './jsx';

export const Fragment = react.Fragment;
export const jsx = (type: ElementType, props: Record<string, unknown>, key?: Key) => react.jsx(type, translateProps(type, props), key);
export const jsxs = (type: ElementType, props: Record<string, unknown>, key?: Key) => react.jsxs(type, translateProps(type, props), key);
