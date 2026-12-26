import { activeCampaign, discounted } from './campaign';
it('abre y cierra con el día de Ecuador continental', () => {
  const deal = {
    kind: 'auto' as const,
    products: ['a'],
    code: '',
    percent: 15,
    margin: 25,
    start: '2026-12-20',
    end: '2026-12-20',
  };
  expect(
    activeCampaign(deal, Date.parse('2026-12-20T04:59:59Z')),
  ).toBeUndefined();
  expect(activeCampaign(deal, Date.parse('2026-12-20T05:00:00Z'))).toEqual(
    deal,
  );
  expect(activeCampaign(deal, Date.parse('2026-12-21T04:59:59Z'))).toEqual(
    deal,
  );
  expect(
    activeCampaign(deal, Date.parse('2026-12-21T05:00:00Z')),
  ).toBeUndefined();
  expect(discounted(175, 10)).toBe(158);
});
