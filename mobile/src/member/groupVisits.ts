import type { Receipt } from "./receiptStatus";

// Solo se reutilizan estados estables al volver a la pestaña. El gesto manual,
// las notificaciones y las consultas tras guardar siempre piden el estado actual.
export function reuseReceipts(rows?: Receipt[]) {
  return !!rows && !rows.some(row =>
    row.status === "processing" || row.status === "review" || row.unassigned);
}

export function reuseRequests(data?: { requests: { pending: boolean }[] }) {
  return !!data && !data.requests.some(row => row.pending);
}
