import { calculateInterestDistribution } from '../charges/interest-distribution-calculator';
import { fromCents, toCents } from '../common/money';
import {
  loanInterestCents,
  projectCapital,
  type SuggestionInput,
} from './loan-suggestions';

export type ClosingRequest = {
  userId: string;
  refund: boolean;
  loan?: { amountCents: number; termMonths: number };
};

// No se simulan propuestas de terceros. Solo el ritmo observado y, si se pide,
// el monto que el titular acaba de introducir en la solicitud.
export function estimateClosing(
  input: SuggestionInput,
  viewer: ClosingRequest,
  feePending: number,
  agasajoPending: number,
) {
  const { userId, refund, loan } = viewer;
  const member = input.members.find((m) => m.userId === userId);
  if (!member || member.status !== 'active') return null;
  function scenario(option?: ClosingRequest['loan']) {
    const close = projectCapital(input, option ? [option] : []);
    const attribution = Object.fromEntries(
      input.members.map(({ userId: id }) => {
        const b = close.members[id];
        return [
          id,
          {
            fee: Math.max(0, b.feeInterest),
            agasajo: Math.max(0, b.agasajoInterest),
          },
        ];
      }),
    );
    const cost = option
      ? loanInterestCents(
          option.amountCents,
          input.ratePercent,
          option.termMonths,
        )
      : 0;
    const people = input.members.map(({ participant: p }) =>
      p.userId === userId
        ? {
            ...p,
            interestPending: fromCents(toCents(p.interestPending) + cost),
          }
        : p,
    );
    const row = calculateInterestDistribution(
      people,
      0,
      true,
      input.policy,
      attribution,
    ).distribution.find((r) => r.userId === userId)!;
    return { book: close.members[userId], row, cost };
  }
  const { book, row } = scenario();
  const fee = Math.max(0, book.feeCapital) + feePending;
  const agasajo = refund
    ? Math.max(0, book.agasajoCapital) + agasajoPending
    : 0;
  const extra = Math.max(0, book.extraRefund);
  const interest = toCents(row.payout);
  let impact;
  if (
    loan &&
    loan.termMonths <= member.maxTerm &&
    input.monthIndex + loan.termMonths <= 11 &&
    (!input.maxAmountCents || loan.amountCents <= input.maxAmountCents)
  ) {
    const changed = scenario(loan);
    impact = {
      before: row.payout,
      after: changed.row.payout,
      cost: fromCents(changed.cost),
      difference: fromCents(
        toCents(changed.row.payout) - interest - changed.cost,
      ),
    };
  }
  return {
    available: true as const,
    fee: fromCents(fee),
    agasajo: fromCents(agasajo),
    extra: fromCents(extra),
    interest: row.payout,
    total: fromCents(fee + agasajo + extra + interest),
    pending: fromCents(feePending + (refund ? agasajoPending : 0)),
    refund,
    attributed: row.attributedInterest,
    thresholdPercent: input.policy.thresholdPercent,
    goal: row.personalThreshold,
    ownPaid: row.interestGenerated,
    ownPending: row.interestPending,
    gap: fromCents(
      Math.max(
        0,
        toCents(row.personalThreshold) - toCents(row.ownInterestConsidered),
      ),
    ),
    basis: input.pace.source,
    impact,
  };
}
