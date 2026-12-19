import { longDay } from "./format";
import type { MemberGroupView } from "./types";

type Summary = {
  today: string;
  due: Pick<MemberGroupView["due"], "overdueTotal" | "next">;
  closeout: Pick<NonNullable<MemberGroupView["closeout"]>, "remaining"> | null;
};

// El servidor ya agrupó las deudas y calculó el fondo. Aquí solo elegimos qué destacar.
export function homeSummary({ due, closeout, today }: Summary) {
  if (due.overdueTotal > 0) {
    return { label: "Pago atrasado", amount: due.overdueTotal, overdue: true };
  }
  if (due.next) {
    const date = longDay(due.next.dueDay, today);
    return { label: due.next.dueDay === today ? "Vence hoy" : `Próximo pago · ${date}`, amount: due.next.total, overdue: false };
  }
  return { label: closeout ? "Ciclo cerrado" : "Sin pagos pendientes", amount: null, overdue: false };
}
