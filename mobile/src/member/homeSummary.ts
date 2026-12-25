import { longDay } from "./format";
import type { MemberGroupView } from "./types";

type Summary = {
  today: string;
  january?: MemberGroupView["january"];
  due: Pick<MemberGroupView["due"], "overdueTotal" | "next"> & { overdueSince?: string | null };
  closeout: Pick<NonNullable<MemberGroupView["closeout"]>, "remaining"> | null;
};

// El servidor ya agrupó las deudas y calculó el fondo. Aquí solo elegimos qué destacar.
export function homeSummary({ due, closeout, today, january }: Summary) {
  if (due.overdueTotal > 0) {
    return { label: due.overdueSince ? "Atraso desde el " + longDay(due.overdueSince, today) : "Pago atrasado", amount: due.overdueTotal, overdue: true };
  }
  if (january && january.pending > 0 && today.slice(0, 7) <= january.period) {
    return { label: "Pendiente de enero · incluye diciembre adelantado", amount: january.pending, overdue: false };
  }
  if (due.next) {
    const date = longDay(due.next.dueDay, today);
    return { label: due.next.dueDay === today ? "Vence hoy" : `Próximo pago · ${date}`, amount: due.next.total, overdue: false };
  }
  return { label: closeout ? "Ciclo cerrado" : "Sin pagos pendientes", amount: null, overdue: false };
}

export function summaryPose(data: Summary) {
  if (data.due.overdueTotal > 0) return null;
  if (data.closeout) return "success";
  return homeSummary(data).amount !== null ? "calendar" : "saving";
}
