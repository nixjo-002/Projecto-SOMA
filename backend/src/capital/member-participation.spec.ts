import { memberPosition } from './member-participation';
import type { VentureBooks } from './capital-books';

const venture: VentureBooks = {
  kind: 'loan',
  id: 'a',
  principalCents: 10000,
  capitalReturnedCents: 5000,
  interestReturnedCents: 500,
  shares: [
    {
      userId: 'one',
      bucket: 'fee',
      funded: 2500,
      capitalReturned: 1250,
      earned: 125,
    },
    {
      userId: 'one',
      bucket: 'extra',
      funded: 1000,
      capitalReturned: 500,
      earned: 50,
    },
    {
      userId: 'two',
      bucket: 'agasajo',
      funded: 5000,
      capitalReturned: 2500,
      earned: 250,
    },
    {
      userId: null,
      bucket: 'soma',
      funded: 1500,
      capitalReturned: 750,
      earned: 75,
    },
  ],
};
it('aísla las bolsas del titular, incluso en financiación mixta', () => {
  const view = memberPosition(venture, 'one');
  expect(view).toMatchObject({
    myFunded: 35,
    myPercent: 35,
    outstanding: 17.5,
    myEarned: 1.75,
    recoveredPercent: 50,
  });
  expect(view?.positions.fee).toMatchObject({
    myFunded: 25,
    myCapitalReturned: 12.5,
    myEarned: 1.25,
    myPercent: 25,
  });
  expect(view?.byBucket).toEqual({ fee: 25, extra: 10 });
  expect(memberPosition(venture, 'other')).toBeNull();
});
it('conserva el centavo pendiente aunque se redondee el porcentaje', () => {
  const share = {
    userId: 'one',
    bucket: 'fee' as const,
    funded: 100000,
    capitalReturned: 99999,
    earned: 0,
  };
  expect(
    memberPosition(
      { ...venture, kind: 'activity', principalCents: 100000, shares: [share] },
      'one',
    ),
  ).toMatchObject({ outstanding: 0.01, recovered: false });
});
