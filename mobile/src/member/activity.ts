import { daysBetween, longDay, money, periodName, shortDay } from "./format";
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
export type EventItem = {
  id: string;
  kind: keyof typeof titles;
  at: string;
  amount?: number;
  months?: number;
  firstDue?: string;
  periods?: string[];
  parts?: { type: string; amount: number }[];
};
const concepts: Record<string, string> = {
  fee: "Cuota",
  adminFee: "Administración",
  agasajo: "Agasajo",
  fine: "Multa",
  loan_capital: "Capital",
  loan_interest: "Interés",
  loan_payment: "Préstamo",
  extra_activity: "Actividad",
  extra_savings: "Ahorro extra",
};

function breakdown(parts?: { label: string; amount: number }[]) {
  return parts?.map((p) => p.label + " " + money(p.amount)).join(" · ");
}

export function eventSummary(event: EventItem) {
  const local = new Date(Date.parse(event.at) - 5 * 3600000).toISOString();
  const at = shortDay(local.slice(0, 10)) + " " + local.slice(0, 4) + " · " + local.slice(11, 16);
  const parts = event.parts?.map((p) => ({ label: concepts[p.type] ?? "Otro", amount: p.amount }));
  const total = parts?.length
    ? parts.reduce((n, p) => n + Math.round(p.amount * 100), 0) / 100
    : event.amount;
  const terms = event.months ? event.months + (event.months === 1 ? " mes" : " meses") : "";
  const first = event.firstDue ? "Primera cuota el " + longDay(event.firstDue, local.slice(0, 10)) : "";
  const periods = event.periods?.filter(period => /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(period)) ?? [];
  const applied = periods.length ? "Para " + periods.map(periodName).join(", ") : "";
  const detail = [applied, breakdown(parts)].filter(Boolean).join(" · ") || [terms, first].filter(Boolean).join(" · ");
  return {
    title: titles[event.kind] + (total && total > 0 ? " · " + money(total) : ""),
    detail: detail || at,
    at: detail ? at : undefined,
  };
}
export type Activity = {
  key: string;
  group: PanelGroup;
  title: string;
  detail: string;
  priority: boolean;
  target: "pagos" | "prestamo" | "grupo";
  receiptId?: string;
  at?: string;
  paymentId?: string;
  loanRequest?: string;
  order: number;
};

export function activityPath(item: Activity) {
  const path = `/socio/${item.group.slug}/${item.target}`;
  if (item.group.account) return path + accountQuery(item.group);
  if (item.loanRequest) return path + "?request=" + encodeURIComponent(item.loanRequest);
  if (item.paymentId) return path + "?payment=" + encodeURIComponent(item.paymentId);
  return item.receiptId ? path + "?receipt=" + encodeURIComponent(item.receiptId) : path;
}

export function accountQuery(group: PanelGroup) {
  return group.account
    ? "?cuenta=" + encodeURIComponent(group.account.id) + "&nombre=" + encodeURIComponent(group.account.label)
    : "";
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
            title: due.overdueParts?.length
              ? "Pago vencido · " + money(due.overdueTotal)
              : "Tienes pagos atrasados",
            at:
              due.overdueParts?.length && due.overdueSince
                ? "Desde el " + shortDay(due.overdueSince)
                : undefined,
            detail:
              breakdown(due.overdueParts) ||
              money(due.overdueTotal) +
                (due.overdueSince ? " · Desde el " + shortDay(due.overdueSince) : " pendientes"),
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
              title:
                (days === 0 ? "Tu pago vence hoy" : days === 1 ? "Tu pago vence mañana" : "Pago próximo") +
                (due.nextParts?.length ? " · " + money(next.total) : ""),
              at: due.nextParts?.length ? shortDay(next.dueDay) : undefined,
              detail: breakdown(due.nextParts) || money(next.total) + " · " + shortDay(next.dueDay),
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
      const loan = event.kind.startsWith("loan_");
      items.push({
        key: [id, event.id, event.kind].join("/"),
        group,
        ...eventSummary(event),
        loanRequest: loan && event.amount ? event.id : undefined,
        paymentId: event.kind === "payment_registered" && event.parts?.length ? event.id : undefined,
        priority: false,
        target: loan ? "prestamo" : "pagos",
        receiptId: event.kind.startsWith("receipt_") ? event.id : undefined,
        order: -time,
      });
    }
  }
  return items.sort(
    (a, b) =>
      Number(b.priority) - Number(a.priority) ||
      a.order - b.order ||
      (a.priority && a.order === -1
        ? compareDue(a.group, b.group, a.group.card?.due.overdueSince, b.group.card?.due.overdueSince)
        : a.group.id.localeCompare(b.group.id)),
  );
}

// Una sola alarma por fecha y cuenta. Solo se usa el próximo vencimiento confirmado de cada grupo.
export function reminderSchedule(groups: PanelGroup[], now: number) {
  const times = new Map<number, number>();
  for (const { card, account, notify } of groups) {
    if (account && !notify) continue;
    if (!card || card.closeout || !card.due.next) continue;
    const { dueDay, total } = card.due.next;
    if (total <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(dueDay)) continue;
    const morning = Date.parse(dueDay + "T09:00:00-05:00");
    const prior = morning - 86400000;
    const time = prior > now ? prior : morning;
    if (time > now) times.set(time, Math.min(times.get(time) ?? morning, morning));
  }
  return [...times.entries()]
    .sort(([a], [b]) => a - b)
    .slice(0, 32)
    .map(([time, due]) => ({ time: String(time), due: String(due) }));
}

export function reminderTimes(groups: PanelGroup[], now: number) {
  return reminderSchedule(groups, now).map((r) => r.time);
}

export function parseRead(text: string | null): string[] {
  try {
    const keys: unknown = JSON.parse(text || "[]");
    return Array.isArray(keys) ? keys.filter((k) => typeof k === "string").slice(0, 300) : [];
  } catch {
    return [];
  }
}
