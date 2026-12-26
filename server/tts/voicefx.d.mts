import type { SpanishJob } from './strain';

export function seedOf(text: string): number;
export function blendStyle(base: Float32Array, other: Float32Array, mix: number): Float32Array;
export function repitch(x: Float32Array, ratio: number, waver?: number, seed?: number): Float32Array;
export function trim(x: Float32Array, keepMs?: number): Float32Array;
export function rms(x: Float32Array): number;
export function breath(seconds: number, level: number, seed: number, size?: number, teeth?: boolean): Float32Array;
export function airy(x: Float32Array, amount: number, seed: number): Float32Array;
export function groan(hum: Float32Array, seconds: number, seed: number): Float32Array;
export function join(parts: (number | Float32Array)[]): Float32Array;
export function perform(job: SpanishJob, say: (phonemes: string, speed: number) => Promise<Float32Array>, seed: number): Promise<Float32Array>;
