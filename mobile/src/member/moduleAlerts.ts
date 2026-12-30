import { dueThroughToday, expiryWindow } from "../business/dailyBrief";
import { replenishment } from "../business/replenishment";
import { openOrder } from "../business/orders";
import { saleRows } from "../business/sales";
import type { Workshop } from "../business/model";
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
  if (data.localCatalog)
    rows.push({
      key: "web",
      title: "Solicitudes web",
      detail: "Por revisar en la bandeja",
      page: "catalog",
      ids: data.inquiryIds ?? [],
    });
  const deliveries = saleRows(data.orders.filter((o) => openOrder(o) && o.delivery.slice(0, 10) <= today));
  const late = deliveries.some((o) => o.delivery.slice(0, 10) < today);
  rows.push({
    key: "deliver",
    title: "Entregas pendientes",
    detail: late ? "Incluye entregas de días anteriores" : "Para hoy",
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
    const ids = data.obligations
      .filter((o) => o.kind === kind && o.reminder_due)
      .map((o) => o.id + "/" + o.due_on);
    for (const p of data.plans ?? [])
      if (p.kind === kind && p.status === "planned" && p.planned_on.slice(0, 10) <= today)
        ids.push("plan/" + p.id + "/" + p.planned_on);
    rows.push({
      key: kind,
      title: kind === "expense" ? "Pagos pendientes" : "Ingresos previstos",
      detail: "Revisa tu agenda hasta hoy",
      page: "agenda",
      ids,
    });
  }
  rows.push({
    key: "loans",
    title: "Préstamos por cobrar",
    detail: "Recordatorios de hoy",
    page: "loans",
    ids: data.loans
      .filter((l) => l.reminder_due && Number(l.outstanding_amount) > 0)
      .map((l) => l.id + "/" + today),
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
