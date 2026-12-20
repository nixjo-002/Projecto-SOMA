// Ejemplo local Los Cedros. Solo funciones puras. No abre la base de datos.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fromCents, splitCents, toCents } from '../src/common/money';
import { DEFAULT_ANNUAL_POLICY } from '../src/groups/annual-policy';
import {
  DEFAULT_CAPITAL_TARGETS,
  type FundingRow,
} from '../src/capital/capital-funding';
import { calculateInterestDistribution } from '../src/charges/interest-distribution-calculator';
import {
  projectAttribution,
  monthlyInterestCents,
  type SuggestionInput,
} from '../src/loan-suggestions/loan-suggestions';

const ids = Array.from({ length: 24 }, (_, i) => 'demo-' + i);
const me = ids[0];
const others = (amount: number): FundingRow[] =>
  splitCents(amount, 23).map((cents, i) => ({
    userId: ids[i + 1],
    bucket: 'fee',
    cents,
  }));
const input: SuggestionInput = {
  monthIndex: 5,
  ratePercent: 5,
  maxAmountCents: 40000,
  policy: DEFAULT_ANNUAL_POLICY,
  rewardPercent: 0,
  members: ids.map((userId, i) => ({
    userId,
    fullName: userId,
    firstName: userId,
    status: 'active',
    overdue: false,
    failedMonths: 0,
    pendingRequest: false,
    hasActiveLoan: i === 0,
    maxTerm: 6,
    lentThisCycleCents: 0,
    participant: {
      userId,
      fullName: userId,
      status: 'active',
      feeContributions: 120,
      agasajoContributions: 30,
      ahorro: 150,
      interestGenerated: [12, 100, 90, 83][i] ?? 0,
      interestPending: [6, 100, 30, 19][i] ?? 0,
    },
  })),
  contributions: ids.flatMap((userId) => [
    { userId, bucket: 'fee' as const, cents: 12000 },
    { userId, bucket: 'agasajo' as const, cents: 3000 },
    { userId, bucket: 'extra' as const, cents: 5000 },
  ]),
  ventures: [
    {
      id: 'abril',
      kind: 'loan',
      principalCents: 100000,
      capitalReturnedCents: 50000,
      interestReturnedCents: 10000,
      fundings: [
        { userId: me, bucket: 'fee', cents: 10000 },
        { userId: me, bucket: 'extra', cents: 2000 },
        ...others(88000),
      ],
    },
    // Los otros tres préstamos se agrupan porque el titular no los financió.
    {
      id: 'otros',
      kind: 'loan',
      principalCents: 220000,
      capitalReturnedCents: 90000,
      interestReturnedCents: 18500,
      fundings: others(220000),
    },
    {
      id: 'feria',
      kind: 'activity',
      principalCents: 40000,
      capitalReturnedCents: 40000,
      interestReturnedCents: 10000,
      fundings: [
        { userId: me, bucket: 'extra', cents: 4000 },
        ...others(36000),
      ],
    },
    {
      id: 'rifa',
      kind: 'activity',
      principalCents: 20000,
      capitalReturnedCents: 0,
      interestReturnedCents: 0,
      fundings: [
        { userId: me, bucket: 'agasajo', cents: 1000 },
        ...others(19000),
      ],
    },
  ],
  pendingByLoan: {
    abril: { capitalCents: 50000, interestCents: 10000 },
    otros: { capitalCents: 130000, interestCents: 5500 },
  },
  targets: DEFAULT_CAPITAL_TARGETS,
  excludedFromExtra: [],
  lendableNowCents: 40000,
  pace: {
    amountCents: 60000,
    lentThisMonthCents: 60000,
    termMonths: 3,
    source: 'cycle',
  },
};

function scenario(amount: number, term: number) {
  const amountCents = toCents(amount);
  const monthly = monthlyInterestCents(amountCents, input.ratePercent);
  const cost = monthly * term;
  const totals = projectAttribution(
    input,
    amount ? [{ amountCents, termMonths: term }] : [],
  );
  // El ritmo de julio a noviembre se reparte cada mes entre tres socios distintos.
  const participants = input.members.map(({ participant: p }, i) => {
    const futureTerm =
      i >= 4 && i < 19 ? Math.min(3, 5 - Math.floor((i - 4) / 3)) : 0;
    const extra =
      i === 0
        ? cost
        : monthlyInterestCents(20000, input.ratePercent) * futureTerm;
    return {
      ...p,
      interestPending: fromCents(toCents(p.interestPending) + extra),
    };
  });
  const attribution = Object.fromEntries(
    ids.map((id) => [id, { fee: totals[id], agasajo: 0 }]),
  );
  const row = calculateInterestDistribution(
    participants,
    0,
    true,
    input.policy,
    attribution,
  ).distribution.find((r) => r.userId === me)!;
  return {
    amount,
    term,
    cost: fromCents(cost),
    total: fromCents(amountCents + cost),
    payments: amount
      ? splitCents(amountCents, term).map((n) => fromCents(n + monthly))
      : [],
    attributed: row.attributedInterest,
    goal: row.personalThreshold,
    paid: row.ownInterestConsidered,
    reaches: row.reachesThreshold,
    payout: row.payout,
    net: fromCents(toCents(row.payout) - toCents(row.ownInterestConsidered)),
  };
}
const base = scenario(0, 0);
const cases = [50, 100, 150, 200, 300, 400].flatMap((amount) =>
  Array.from({ length: 11 - input.monthIndex }, (_, i) => {
    const result = scenario(amount, i + 1);
    return {
      ...result,
      difference: fromCents(toCents(result.net) - toCents(base.net)),
    };
  }),
);
const data = {
  gap: fromCents(Math.max(0, toCents(base.goal) - toCents(base.paid))),
  rate: input.ratePercent,
  threshold: input.policy.thresholdPercent,
  base,
  cases,
};
writeFileSync(
  resolve(__dirname, '../../mobile/src/member/demoScenarios.json'),
  JSON.stringify(data, null, 2) + '\n',
);
