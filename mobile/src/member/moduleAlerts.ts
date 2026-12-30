import { money, shortDay } from "./format";
import { dueThroughToday, expiryWindow } from "../business/dailyBrief";
import { replenishment } from "../business/replenishment";
import { openOrder } from "../business/orders";
import { saleRows } from "../business/sales";
import { money as cents, type Workshop } from "../business/model";
import type { MyFinance } from "./finance/types";

export type AlertRow = {
  key: string;
  title: string;
  detail: string;
  page: string;
  ids: string[];
};
export function businessAlerts(data: Workshop, today: string): AlertRow[] {
  const rows: AlertRow[] = [];
  const inquiry = data.latestInquiry;
  const product = inquiry && data.products?.find((p) => p.id === inquiry.product);
  if (data.localCatalog)
    rows.push({
      key: "web",
      title: "Solicitudes web",
      detail: inquiry
        ? [
            (data.inquiryIds?.length === 1 ? "" : "Última solicitud de ") + inquiry.name,
            inquiry.lines === 1 && product
              ? inquiry.quantity + " × " + product.name
              : inquiry.quantity + " uds.",
            cents(inquiry.total),
            inquiry.delivery && "Entrega el " + shortDay(inquiry.delivery.slice(0, 10)),
          ]
            .filter(Boolean)
            .join(" · ")
        : "Por revisar en la bandeja",
      page: "catalog",
      ids: data.inquiryIds ?? [],
    });
  const deliveries = saleRows(data.orders.filter((o) => openOrder(o) && o.delivery.slice(0, 10) <= today));
  const delivery = deliveries.length === 1 ? deliveries[0] : undefined;
  const client = delivery && data.customers?.find((c) => c.id === delivery.customer);
  const late = deliveries.some((o) => o.delivery.slice(0, 10) < today);
  rows.push({
    key: "deliver",
    title: "Entregas pendientes",
    detail:
      delivery && client
        ? client.name +
          " · " +
          shortDay(delivery.delivery.slice(0, 10)) +
          " · " +
          delivery.delivery.slice(11, 16)
        : late
          ? "Incluye entregas de días anteriores"
          : "Para hoy",
    page: late ? "order" : "order/today",
    ids: deliveries.map((o) => (o.cart ?? o.quote) + "/" + o.delivery),
  });
  rows.push({
    key: "collect",
    title: "Cobros a clientes",
    detail: "Con saldo pendiente hasta hoy",
    page: "order/collect",
    ids: saleRows(data.orders.filter((o) => dueThroughToday(o, today))).map(
      (o) => (o.cart ?? o.quote) + "/" + (o.paymentDue ?? ""),
    ),
  });
  if (data.cash)
    rows.push({
      key: "bills",
      title: "Cuentas por pagar",
      detail: "Vencidas o con vencimiento hoy",
      page: "cash/bills",
      ids: data.cash.bills
        .filter((b) => b.remaining > 0 && b.due <= today)
        .map((b) => b.sequence + "/" + b.due),
    });
  if (data.stock.inventoryMode !== "off") {
    const tomorrow = new Date(Date.parse(today + "T00:00Z") + 86400000).toISOString().slice(0, 10);
    rows.push({
      key: "expiry",
      title: "Vencimiento de lotes",
      detail: "Vencidos o por vencer hasta mañana",
      page: "stock/expiry",
      ids: expiryWindow(data.stock.lots, tomorrow).map((l) => l.id + "/" + l.expiry),
    });
    rows.push({
      key: "low",
      title: "Stock bajo",
      detail: "Insumos por debajo del mínimo",
      page: "stock/restock",
      ids: replenishment(data, today)
        .filter((r) => r.low)
        .map((r) => r.offer.id),
    });
  }
  return rows;
}

export function financeAlerts(data: MyFinance, today: string): AlertRow[] {
  const rows: AlertRow[] = [];
  for (const kind of ["expense", "income"] as const) {
    const reminders = [
      ...data.obligations
        .filter((o) => o.kind === kind && o.reminder_due)
        .map((o) => ({ ...o, day: o.due_on, id: o.id + "/" + o.due_on })),
      ...(data.plans ?? [])
        .filter((p) => p.kind === kind && p.status === "planned" && p.planned_on.slice(0, 10) <= today)
        .map((p) => ({ ...p, day: p.planned_on, id: "plan/" + p.id + "/" + p.planned_on })),
    ];
    const ids = reminders.map((r) => r.id);
    const total = reminders.reduce((sum, r) => sum + Math.round(Number(r.amount) * 100), 0);
    const only = reminders.length === 1 ? reminders[0] : undefined;
    const detail =
      Number.isFinite(total) && total > 0
        ? [only?.description, money(total / 100), only && shortDay(only.day.slice(0, 10))]
            .filter(Boolean)
            .join(" · ")
        : "Revisa tu agenda hasta hoy";
    rows.push({
      key: kind,
      title: kind === "expense" ? "Pagos pendientes" : "Ingresos previstos",
      detail,
      page: "agenda",
      ids,
    });
  }
  const loans = data.loans.filter((l) => l.reminder_due && Number(l.outstanding_amount) > 0);
  rows.push({
    key: "loans",
    title: "Préstamos por cobrar",
    detail:
      loans.length === 1
        ? [loans[0].borrower_name, "Saldo " + money(Number(loans[0].outstanding_amount))]
            .filter(Boolean)
            .join(" · ")
        : "Recordatorios de hoy",
    page: "loans",
    ids: loans.map((l) => l.id + "/" + today),
  });
  return rows;
}

export function alertKeys(row: AlertRow) {
  return row.ids.map((id) => row.key + ":" + id);
}
export function newAlerts(rows: AlertRow[], before: string[], enabled: string[]) {
  const prior = new Set(before);
  return rows.filter((row) => enabled.includes(row.key) && alertKeys(row).some((id) => !prior.has(id)));
}
