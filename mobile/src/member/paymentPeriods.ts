import type { DueGroup, PaidGroup } from "./types";

const cents = (amount: number) => Math.round(amount * 100);

// Se filtra por el mes del cargo, aunque el comprobante se haya recibido antes.
export function paymentsForPeriod(groups: PaidGroup[], period?: string) {
  return groups.flatMap(group => {
    const lines = period ? group.lines.filter(line => line.period === period) : group.lines;
    if (!lines.length) return [];
    const split = lines.length !== group.lines.length;
    const total = split
      ? lines.reduce((sum, line) => sum + cents(line.amount) + cents(line.fine), 0) / 100
      : group.total;
    return [{ ...group, lines, total, receiptTotal: split ? group.total : undefined }];
  });
}

export function duesForPeriod(groups: DueGroup[], period?: string) {
  return groups.flatMap(({ key, overdue, dueDay, lines, total }) => {
    const visible = period ? lines.filter(line => line.period === period) : lines;
    if (!visible.length) return [];
    // El saldo de cada línea ya incluye su multa viva.
    return [{ key, overdue, dueDay, lines: visible, total: visible.length === lines.length
      ? total : visible.reduce((sum, line) => sum + cents(line.amount), 0) / 100 }];
  });
}
