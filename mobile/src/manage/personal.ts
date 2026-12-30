export const personalRoot = "manage/personal";
export const personalPanel = "/admin/personal";
export function accountId(path: string) {
  const match = /^\/admin\/personal\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})(?:\?.*)?$/i.exec(path);
  return match?.[1].toLowerCase();
}
export function openingAmount(text: string) {
  const clean = text.trim().replace(",", ".");
  return /^-?\d{1,10}(\.\d{1,2})?$/.test(clean) ? Number(clean) : null;
}
export function effectiveRate(text: string) {
  const clean = text.trim().replace(",", ".");
  if (!/^\d{1,2}(\.\d{1,4})?$/.test(clean)) return null;
  const pct = Number(clean);
  return pct >= 0.01 && pct <= 50 ? Math.round(pct * 10000) / 1000000 : null;
}
export type InterestDetails = {
  settings: {
    enabled: boolean;
    effectiveRate: number;
    dayBasis: number;
    includeGroupCapital: boolean;
    startOn: string | null;
    accountLabel: string;
  };
  accruals: {
    id: string;
    accrualOn: string;
    computedAmount: number;
    recordedAmount: number;
    bankAmount: number | null;
    days: number;
  }[];
  upcomingHolidays: { date: string; name: string }[];
};
export type Projection = {
  totalInterest: number;
  endBalance: number;
  baseBalance: number;
  approximate: boolean;
  months: { month: string; interest: number; endBalance: number; partial: boolean }[];
};
