import type { Share } from "../member/GroupResults";

export type LoanShare = Share & { bucket: string };
type Source = { bucket: string; label: string; funded: number; returned: number; interest: number; shares: LoanShare[] };

function cents(amount: number) {
  const value = Math.round(amount * 100);
  return Number.isFinite(amount) && Number.isSafeInteger(value) && value / 100 === amount ? value : NaN;
}

// El libro de capital ya atribuyó cada centavo. No volver a repartir por porcentajes redondeados.
export function loanFunding(principal: number, shares: LoanShare[], activity?: { recovered: number; gain: number }) {
  if (!shares.length) return { status: "missing" } as const;
  const sources = new Map<string, Source>();
  let funded = 0;
  let returned = 0;
  let interest = 0;
  for (const share of shares) {
    const amount = cents(share.funded);
    const paid = cents(share.capitalReturned);
    const earned = cents(share.earned);
    if (!(amount > 0 && paid >= 0 && paid <= amount && earned >= 0) || !share.bucket || !share.bucketLabel)
      return { status: "mismatch" } as const;
    const source = sources.get(share.bucket) ?? {
      bucket: share.bucket, label: share.bucketLabel, funded: 0, returned: 0, interest: 0, shares: [] as LoanShare[],
    };
    source.funded += amount;
    source.returned += paid;
    source.interest += earned;
    source.shares.push(share);
    sources.set(share.bucket, source);
    funded += amount;
    returned += paid;
    interest += earned;
  }
  if (funded !== cents(principal) || (activity && (returned !== cents(activity.recovered) || interest !== cents(activity.gain)))) return { status: "mismatch" } as const;
  return {
    status: "ready", funded, returned, remaining: funded - returned, interest,
    sources: [...sources.values()].sort((a, b) => b.funded - a.funded),
  } as const;
}
