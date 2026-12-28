import type { CollectionMonth, Transfer } from "./services";

export const reconciliation = {
  matched: "Conciliada",
  missing: "Falta el ingreso personal",
  voided: "El ingreso personal está anulado",
  recipient: "El destinatario es diferente",
  kind: "El movimiento personal no es un ingreso",
  amount: "El importe personal es diferente",
  date: "La fecha del ingreso es diferente",
} satisfies Record<Transfer["reconciliation"], string>;

export function orderTransfers(month: CollectionMonth, onlyIssues: boolean) {
  const issues = month.transfers.filter((t) => t.reconciliation !== "matched");
  return onlyIssues ? issues : [...issues, ...month.transfers.filter((t) => t.reconciliation === "matched")];
}
