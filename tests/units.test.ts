import { describe, expect, it } from 'vitest';
import { formatLabValue, refRangeText } from '../shared/units';

describe('SI units', () => {
  it('converts HbA1c with the NGSP–IFCC master equation, which has an offset', () => {
    expect(formatLabValue('a1c', 7, 'SI')).toBe('53');
    expect(formatLabValue('a1c', 8.4, 'SI')).toBe('68');
    expect(refRangeText('a1c', 'F', 'SI')).toBe('20 – 38');
    expect(formatLabValue('a1c', 8.4, 'US')).toBe('8.4');
  });

  it('converts analytes without an offset by their factor alone', () => {
    expect(formatLabValue('creat', 1, 'SI')).toBe('88');
    expect(formatLabValue('glu', 100, 'SI')).toBe('5.5');
  });
});
