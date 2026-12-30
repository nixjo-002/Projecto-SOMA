import { daysBetween, money, shortDay } from "./format";
import { compareDue, type PanelGroup } from "./panelGroups";

const titles = {
  payment_registered: "Pago registrado en Caja",
  loan_pending: "Solicitud de préstamo en revisión",
  loan_approved: "Préstamo aprobado",
  loan_rejected: "Solicitud de préstamo rechazada",
  loan_cancelled: "Solicitud cancelada",
  receipt_processing: "Comprobante recibido",
  receipt_registered: "Comprobante registrado",
  receipt_review: "Comprobante en revisión",
  receipt_dismissed: "Comprobante descartado",
};
export type EventItem = { id: string; kind: keyof typeof titles; at: string };
export type Activity = {
  key: string;
  group: PanelGroup;
  title: string;
  detail: string;
  priority: boolean;
  target: "pagos" | "prestamo" | "grupo";
  receiptId?: string;
  order: number;
};

export function activityPath(item: Activity) {
  const path = `/socio/${item.group.slug}/${item.target}`;
  if (item.group.account) return path + accountQuery(item.group);
  return item.receiptId ? path + "?receipt=" + encodeURIComponent(item.receiptId) : path;
}

export function accountQuery(group: PanelGroup) {
  return group.account ? "?cuenta=" + encodeURIComponent(group.account.id) + "&nombre=" + encodeURIComponent(group.account.label) : "";
}

export function activityFor(groups: PanelGroup[]) {
  const items: Activity[] = [];
  for (const group of groups) {
    if (group.account && !group.notify) continue;
    const { card } = group;
    const id = group.account ? group.id + "/" + group.account.id : group.id;
    if (card) {
      const { due, closeout, today } = card;
      if (closeout) {
        items.push({
          key: id + "/close/" + closeout.paid + "/" + closeout.remaining,
          group,
          title: "Cierre del grupo aprobado",
          detail: closeout.remaining > 0 ? money(closeout.remaining) + " por recibir" : "Entrega completada",
          priority: false,
          target: "grupo",
          order: 0,
        });
      } else {
        if (due.overdueTotal > 0)
          items.push({
            key: id + "/overdue/" + due.overdueTotal,
            group,
            title: "Tienes pagos atrasados",
            detail: money(due.overdueTotal) + (due.overdueSince ? " · Desde el " + shortDay(due.overdueSince) : " pendientes"),
            priority: true,
            target: "pagos",
            order: -1,
          });
        const next = due.next;
        if (next) {
          const days = daysBetween(today, next.dueDay);
          if (days >= 0 && days <= 7)
            items.push({
              key: [id, next.dueDay, next.total, days <= 1 ? days : "week"].join("/"),
              group,
              title: days === 0 ? "Tu pago vence hoy" : days === 1 ? "Tu pago vence mañana" : "Pago próximo",
              detail: money(next.total) + " · " + shortDay(next.dueDay),
              priority: true,
              target: "pagos",
              order: days,
            });
        }
      }
    }
    for (const event of group.activity ?? []) {
      if (!Object.hasOwn(titles, event.kind)) continue;
      const time = Date.parse(event.at);
      if (!Number.isFinite(time)) continue;
      const date = new Date(time - 5 * 3600000).toISOString().slice(0, 10);
      const loan = event.kind.startsWith("loan_");
      items.push({
        key: [id, event.id, event.kind].join("/"),
        group,
        title: titles[event.kind],
        detail: shortDay(date) + " " + date.slice(0, 4),
        priority: false,
        target: loan ? "prestamo" : "pagos",
        receiptId: event.kind.startsWith("receipt_") ? event.id : undefined,
        order: -time,
      });
    }
  }
  return items.sort((a, b) => Number(b.priority) - Number(a.priority) || a.order - b.order ||
    (a.priority && a.order === -1
      ? compareDue(a.group, b.group, a.group.card?.due.overdueSince, b.group.card?.due.overdueSince)
      : a.group.id.localeCompare(b.group.id)));
}

// Una sola alarma por fecha y cuenta. Solo se usa el próximo vencimiento confirmado de cada grupo.
export function reminderTimes(groups: PanelGroup[], now: number) {
  const times = new Set<number>();
  for (const { card, account, notify } of groups) {
    if (account && !notify) continue;
    if (!card || card.closeout || !card.due.next) continue;
    const { dueDay, total } = card.due.next;
    if (total <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(dueDay)) continue;
    const morning = Date.parse(dueDay + "T09:00:00-05:00");
    const prior = morning - 86400000;
    const time = prior > now ? prior : morning;
    if (time > now) times.add(time);
  }
  return [...times]
    .sort((a, b) => a - b)
    .slice(0, 32)
    .map(String);
}

export function parseRead(text: string | null): string[] {
  try {
    const keys: unknown = JSON.parse(text || "[]");
    return Array.isArray(keys) ? keys.filter((k) => typeof k === "string").slice(0, 300) : [];
  } catch {
    return [];
  }
}
