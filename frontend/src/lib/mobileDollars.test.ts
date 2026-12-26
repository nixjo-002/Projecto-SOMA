import { expect, it } from 'vitest';
import { mobileDollars } from './mobileDollars';

it('presenta los importes del informe integrado igual que la caja nativa', () => {
  expect(mobileDollars(1234.5)).toBe('$1,234.50');
  expect(mobileDollars(-85.07)).toBe('-$85.07');
  expect(mobileDollars(-0)).toBe('$0.00');
});
