import { periodName } from "../member/format";

export type Voucher = {
  id: string;
  total: number;
  day: string;
  bank?: string;
  reference?: string;
  origin?: string;
  account?: string;
  destination?: string;
  names: string[];
  labels: string[];
  periods: string[];
  count: number;
  adjusted: { id: string; period: string }[];
};
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export const validMonth = (period: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(period);
export function voucherIndex(row: Voucher) {
  const months = [...row.periods, row.day.slice(0, 7)].filter(validMonth);
  return plain(
    [
      row.bank,
      row.reference,
      row.origin,
      row.day,
      ...row.names,
      ...row.labels,
      ...months,
      ...months.map(periodName),
    ].join(" "),
  );
}
export function matchesVoucher(index: string, query: string) {
  return plain(query)
    .trim()
    .split(/\s+/)
    .every((word) => index.includes(word));
}
