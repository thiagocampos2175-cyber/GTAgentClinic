import { describe, expect, it } from 'vitest';
import { ANALYTES, refRange } from '../shared/catalog';
import { computeFlag, formatLabChange, formatLabValue, refRangeText, textInSI } from '../shared/units';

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

describe('every analyte in SI units', () => {
  const numeric = Object.values(ANALYTES).filter((a) => !a.text);
  it('has an SI unit and factor, and keeps its range readable after rounding', () => {
    for (const a of numeric) {
      expect(a.unitSI ?? a.unit, a.code).not.toMatch(/mg\/dL|g\/dL|mEq|ng\/mL|pg\/mL|µL|ng\/dL|mmHg/);
      if (/mg\/dL|g\/dL|mEq|ng\/mL|pg\/mL|µL|ng\/dL|mmHg/.test(a.unit)) expect(a.toSI, a.code).toBeDefined();
      for (const sex of ['M', 'F'] as const) {
        const [lo, hi] = refRange(a, sex)!;
        expect(Number(formatLabValue(a.code, lo, 'SI')), a.code).toBeLessThan(Number(formatLabValue(a.code, hi, 'SI')));
      }
    }
  });

  it('matches published SI limits', () => {
    expect(refRangeText('creat', 'M', 'SI')).toBe('65 – 119');
    expect(refRangeText('bun', 'M', 'SI')).toBe('2.5 – 7.1');
    expect(refRangeText('glu', 'M', 'SI')).toBe('3.9 – 7.8');
    expect(refRangeText('ca', 'M', 'SI')).toBe('2.15 – 2.57');
    expect(refRangeText('mg', 'M', 'SI')).toBe('0.70 – 0.99');
    expect(refRangeText('hgb', 'F', 'SI')).toBe('120 – 155');
    expect(refRangeText('tbili', 'M', 'SI')).toBe('2 – 21');
    expect(refRangeText('ft4', 'M', 'SI')).toBe('10.3 – 23.2');
  });

  it('a high HDL is not abnormal, a limit itself is critical', () => {
    expect(refRangeText('hdl', 'F', 'SI')).toBe('≥ 1.3');
    expect(computeFlag('hdl', 120, 'F')).toBeUndefined();
    expect(computeFlag('hdl', 45, 'F')).toBe('L');
    expect(computeFlag('trop', 52, 'M')).toBe('HH');
  });

  it('a change in HbA1c leaves out the offset', () => {
    expect(formatLabChange('a1c', 1, 'SI')).toBe('+11');
    expect(formatLabChange('creat', -0.5, 'SI')).toBe('-44');
  });
});

describe('laboratory values inside texts', () => {
  it('converts what it can name', () => {
    expect(textInSI('Creatinina de 1.0 mg/dL y calcio de 9.5 mg/dL hace seis meses.')).toBe('Creatinina de 88 µmol/L y calcio de 2.37 mmol/L hace seis meses.');
    expect(textInSI('BASAL: creatinina 1.2–1.3 mg/dl; independiente')).toBe('BASAL: creatinina 106–115 µmol/L; independiente');
    expect(textInSI('Creatinina basal de 1.2 a 1.3. Cognición')).toBe('Creatinina basal de 106 a 115 µmol/L. Cognición');
    expect(textInSI('la creatinina volvió a 1.3 y se fue')).toBe('la creatinina volvió a 115 µmol/L y se fue');
    expect(textInSI('Hemoglobina de 9.6 g/dL. Última HbA1c 8.4% en agosto. LDL 162 sin la estatina.')).toBe('Hemoglobina de 96 g/L. Última HbA1c 68 mmol/mol en agosto. LDL 4.2 mmol/L sin la estatina.');
    expect(textInSI('SpO2 95% AA, glucemia capilar 212. Vía 18G')).toBe('SpO2 95% AA, glucemia capilar 11.8 mmol/L. Vía 18G');
  });
  it('leaves doses, other numbers and converted values alone', () => {
    for (const t of ['carbonato de calcio de 750 mg', 'creatinina de 88 µmol/L', 'creatinina en 2 h', 'glucosa 5.5 mmol/L', 'glucosa 50 g en bolo', 'Glu 5.5 mmol/L', 'Repetir lactato (inicial > 2 mmol/l)', 'La creatinina 2 veces al día']) expect(textInSI(t)).toBe(t);
  });
});
