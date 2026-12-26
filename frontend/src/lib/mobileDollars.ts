// Coincide con mobile/src/member/format.ts, incluidos el signo y los centavos.
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function mobileDollars(value: number) {
  return dollars.format(value === 0 ? 0 : value);
}
