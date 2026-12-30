import { money, shortDay } from "../member/format";
import { groupPath } from "../management";

export const labels = {
  receipts: "Comprobantes",
  loans: "Solicitudes de préstamo",
  services: "Pagos de servicios",
  cash: "Movimientos de Caja",
};
export type Topic = keyof typeof labels;
export type Notice = {
  topic: Topic;
  slug: string | null;
  name: string | null;
  total: number;
  first: string;
  newest: string;
  latest: string;
  preview_at?: string;
  person?: string | null;
  operation?: string | null;
  amount?: number | null;
};
const prefix = (n: Notice) => [n.topic, n.slug, ""].join("/");
export const noticeKey = (n: Notice) => prefix(n) + Date.parse(n.latest) + "/" + n.newest;
export function target(n: Notice) {
  if (n.topic === "receipts") return "/admin/receipt-review";
  if (n.topic === "services") return "/admin/subscriptions";
  if (!n.slug || !/^[a-zA-Z0-9-]{1,120}$/.test(n.slug)) return null;
  if (n.topic === "cash") return groupPath(n.slug, "pagos");
  return groupPath(n.slug, "prestamos", n.first);
}
export function unread(rows: Notice[], seen: string[]) {
  return rows.filter(
    (n) =>
      !seen.some(
        (key) =>
          key === noticeKey(n) ||
          (key.startsWith(prefix(n)) && Number(key.split("/")[2]) > Date.parse(n.latest)),
      ),
  );
}
export function additions(previous: Notice[], rows: Notice[]) {
  return rows.filter((n) => {
    const old = previous.find((p) => p.topic === n.topic && p.slug === n.slug);
    return !old || (n.newest !== old.newest && Date.parse(n.latest) >= Date.parse(old.latest));
  });
}

export function preview(n: Notice) {
  const at = Date.parse(n.preview_at ?? n.latest);
  const local = Number.isFinite(at) ? new Date(at - 5 * 3600000).toISOString() : "";
  const operation: Record<string, string> = {
    payment: "Cobro",
    out: "Salida",
    in: "Entrada",
    error: "Error de lectura",
    review: "Revisar comprobante",
    business: "Mi negocio",
    web: "Mi negocio con web",
    personal: "Finanzas personales",
    request: "Préstamo",
  };
  const what = n.operation ? operation[n.operation] : "";
  const when = local ? shortDay(local.slice(0, 10)) + " · " + local.slice(11, 16) : "";
  const summary = [n.person, what, n.amount != null && money(n.amount)].filter(Boolean).join(" · ");
  return [n.total > 1 ? (n.topic === "cash" ? "Último" : "Primero") : "", summary, when]
    .filter(Boolean)
    .join(" · ");
}
