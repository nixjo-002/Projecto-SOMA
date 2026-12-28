// Forma de GET /api/mobile/manage/receipts (frontend/src/lib/mobileReceiptsView.ts).
export type MobileReceipt = {
  id: string;
  outcome: { label: string; tone: "green" | "blue" | "amber" | "rose" | "slate" };
  open: boolean;
  receivedAt: string;
  amount: number | null;
  paidDay: string | null;
  bank: string | null;
  transactionId: string | null;
  caption: string | null;
  phoneEnd: string | null;
  member: { id: string; name: string } | null;
  group: { id: string; name: string; slug: string | null } | null;
  cause: string;
  summary: string | null;
  action: string | null;
  hasImage: boolean;
  canRetry: boolean;
  canDismiss: boolean;
  canPay: boolean;
};
export type ReceiptsView = {
  counts: { open: number; unidentified: number; failures: number };
  open: MobileReceipt[];
  recent: MobileReceipt[];
};

export const receiptsRequest = { path: "manage/receipts", key: "receipts" };

/** Los mismos motivos que el descarte en la web (DISMISS_REASON_OPTIONS, lib/receiptOutcome.ts). */
export const DISMISS_REASONS = ["Comprobante duplicado", "Comprobante ilegible", "No corresponde a este grupo", "Otro motivo"];

// Solo organiza la bandeja. Los permisos de cobro siguen llegando del servidor.
export type PendingFilter = "all" | "assign" | "review";

export function pendingLists(rows: MobileReceipt[]) {
  const assign: MobileReceipt[] = [];
  const review: MobileReceipt[] = [];
  for (const row of rows) {
    const identified = row.member && row.group?.slug;
    const complete = row.amount != null && row.amount > 0 && row.hasImage;
    (row.canPay && identified && complete && !row.canRetry ? assign : review).push(row);
  }
  return { all: rows, assign, review };
}

function normalized(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function filterReceipts(rows: MobileReceipt[], query: string) {
  const terms = normalized(query.trim()).split(/\s+/).filter(Boolean);
  if (!terms.length) return rows;
  return rows.filter(row => {
    const fields = normalized([row.member?.name, row.group?.name, row.bank, row.transactionId,
      row.phoneEnd, row.paidDay, row.outcome.label, row.caption, row.cause].join(" "));
    return terms.every(term => {
      if (/^\$?\d+(?:[.,]\d{1,2})?$/.test(term)) {
        const amount = Number(term.replace("$", "").replace(",", "."));
        if (row.amount === amount) return true;
      }
      return fields.includes(term);
    });
  });
}

// El siguiente se elige entre los pendientes que siguen visibles tras actualizar.
export function nextPending(rows: MobileReceipt[], previous: string[], id: string) {
  const index = previous.indexOf(id);
  const available = new Map(rows.filter(r => r.open && r.id !== id).map(r => [r.id, r]));
  for (const key of previous.slice(index + 1).concat(previous.slice(0, Math.max(index, 0)))) {
    const match = available.get(key);
    if (match) return match;
  }
  return available.values().next().value;
}
