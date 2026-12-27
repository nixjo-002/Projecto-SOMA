import { money } from "./model";

export function deliveryAction(balance: number, grouped = false) {
  if (balance > 0) return grouped ? "Entregar todo con saldo pendiente" : "Entregar con saldo pendiente";
  return grouped ? "Registrar entrega conjunta" : "Registrar entrega";
}

export function deliveryBalance(balance: number, paymentDue?: string | null) {
  if (balance <= 0) return "Pagado en su totalidad.";
  const date = paymentDue ? " · Pago acordado para el " + paymentDue.split("-").reverse().join("/") : "";
  return "Quedarán por cobrar " + money(balance) + date + ". La entrega no registra un cobro.";
}
