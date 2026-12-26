import type { SpanishJob } from './strain';

export function seedOf(text: string): number;
export function rms(x: Float32Array): number;
export function breath(seconds: number, level: number, seed: number): Float32Array;
export function join(parts: (number | Float32Array)[]): Float32Array;
export function breathe(x: Float32Array, gaps: number[], job: Pick<SpanishJob, 'breath' | 'gasp' | 'air'>, seed: number): Float32Array;
