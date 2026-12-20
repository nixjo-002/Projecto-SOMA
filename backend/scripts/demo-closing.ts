// Ejemplo local Los Cedros. Solo funciones puras. No abre la base de datos.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fromCents, splitCents } from '../src/common/money';
import { DEFAULT_ANNUAL_POLICY } from '../src/groups/annual-policy';
import {
  DEFAULT_CAPITAL_TARGETS,
  type FundingRow,
} from '../src/capital/capital-funding';
import { estimateClosing } from '../src/loan-suggestions/member-closing';
import {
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

// Tres socios por mes tomarían $200 cada uno de julio a noviembre.
for (let i = 4; i < 19; i++) {
  const term = Math.min(3, 5 - Math.floor((i - 4) / 3));
  input.members[i].participant.interestPending = fromCents(
    monthlyInterestCents(20000, input.ratePercent) * term,
  );
}
const data = estimateClosing(input, { userId: me, refund: true }, 12000, 3000);
if (!data) throw new Error('Falta el socio de demostración');
writeFileSync(
  resolve(__dirname, '../../mobile/src/member/demoClosing.json'),
  JSON.stringify(data, null, 2) + '\n',
);
