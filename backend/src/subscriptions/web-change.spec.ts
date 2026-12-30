import { webQuote } from './web-change';
const plans = [
  { code: 'business', months: 1, cents: 375, revision: 1 },
  { code: 'web', months: 1, cents: 750, revision: 2 },
];
const p = {
  plan: 'business',
  action: 'payment',
  starts: '2026-12-01',
  ends: '2027-01-01',
  months: 1,
};
const day = '2026-12-17';
it('charges only the remaining days with one rounding and a common end', () => {
  expect(webQuote(day, [p], plans)).toMatchObject({
    kind: 'upgrade',
    days: 15,
    cents: 181,
    ends: p.ends,
    renewal: 750,
  });
  expect(webQuote(p.starts, [p], plans)?.cents).toBe(375);
  expect(webQuote(p.ends, [p], plans)).toBeNull();
  expect(
    webQuote(
      '2028-02-29',
      [{ ...p, starts: '2028-02-01', ends: '2028-03-01' }],
      plans,
    )?.cents,
  ).toBe(13);
});
it('counts prepaid periods once and ignores pause/resume entries', () => {
  const next = { ...p, starts: p.ends, ends: '2027-02-01' };
  expect(
    webQuote(day, [{ ...next, action: 'resume' }, next, p], plans)?.cents,
  ).toBe(556);
  expect(webQuote(day, [next], plans)).toBeNull();
  expect(webQuote(day, [{ ...p, action: 'pause' }, p], plans)).toBeNull();
  expect(
    webQuote(day, [{ ...p, trial: 30, action: 'courtesy' }], plans),
  ).toBeNull();
  expect(webQuote(day, [p], [plans[0], { ...plans[1], months: 3 }])).toBeNull();
});
it('cancellation and reversal never charge again or extend access', () => {
  expect(webQuote(day, [{ ...p, plan: 'web' }], plans)).toMatchObject({
    kind: 'cancel',
    cents: 0,
    renewal: 375,
    ends: p.ends,
  });
  expect(webQuote(day, [{ ...p, webUntil: p.ends }], plans)).toMatchObject({
    kind: 'restore',
    cents: 0,
    ends: p.ends,
  });
  expect(webQuote(day, [{ ...p, webUntil: '2026-12-20' }], plans)).toBeNull();
});
it('charges only Web across two courtesy periods, including a partial first month', () => {
  const first = {
    ...p,
    action: 'courtesy',
    starts: '2026-12-28',
    ends: '2027-01-28',
  };
  const next = { ...first, starts: first.ends, ends: '2027-02-28' };
  expect(webQuote('2026-12-30', [next, first], plans)).toMatchObject({
    days: 60,
    cents: 726,
    renewal: 750,
  });
});
