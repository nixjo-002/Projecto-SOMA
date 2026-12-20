import { fromCents } from '../common/money';
import type { VentureBooks, VentureShare } from './capital-books';
import { CAPITAL_BUCKETS } from './capital-funding';

function position(shares: VentureShare[], principal: number) {
  const funded = shares.reduce((sum, s) => sum + s.funded, 0);
  const returned = shares.reduce((sum, s) => sum + s.capitalReturned, 0);
  return {
    myFunded: fromCents(funded),
    myPercent:
      principal > 0 ? Math.round((funded / principal) * 10000) / 100 : 0,
    myCapitalReturned: fromCents(returned),
    myEarned: fromCents(shares.reduce((sum, s) => sum + s.earned, 0)),
    outstanding: fromCents(funded - returned),
    recoveredPercent:
      funded > 0 ? Math.round((returned / funded) * 10000) / 100 : 0,
    recovered: returned >= funded,
  };
}

export function memberPosition(venture: VentureBooks, userId: string) {
  const mine = venture.shares.filter((s) => s.userId === userId);
  if (!mine.length) return null;
  const entries = CAPITAL_BUCKETS.flatMap((bucket) => {
    const parts = mine.filter((s) => s.bucket === bucket);
    return parts.length
      ? [[bucket, position(parts, venture.principalCents)] as const]
      : [];
  });
  return {
    ...position(mine, venture.principalCents),
    positions: Object.fromEntries(entries),
    byBucket: Object.fromEntries(
      entries.map(([key, value]) => [key, value.myFunded]),
    ),
  };
}
