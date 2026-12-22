export const paymentKey = (group: string, member: string) => `payment-${group}-${member}`;
export type PaymentAttempt = { id: string; total: number; intakeId?: string };
export type PaymentResult = { status: "closed" | "reversed" } | { status: "applied"; total: number; voucherId: string };

export function checkedPayment(result: PaymentResult, attempt: PaymentAttempt) {
  if (result.status === "closed" || result.status === "reversed") return result.status;
  if (result.status === "applied" && result.voucherId && result.total === attempt.total) return "applied";
  throw new Error("No se pudo verificar el importe. Revisa el historial antes de continuar.");
}
