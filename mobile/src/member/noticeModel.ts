import type { PanelGroup } from "./panelGroups";

export const topics = { payments: "Pagos registrados", loans: "Decisiones de préstamos" };
export type Topic = keyof typeof topics;
export type Settings = Record<Topic, boolean> & { registration?: string };
export const none: Settings = { payments: false, loans: false };

export function noticeRoute(groups: PanelGroup[], settings: Settings, data: Record<string, unknown>) {
  const { category, club, registration } = data;
  if (!registration || registration !== settings.registration) return;
  if ((category !== "loans" && category !== "payments") || !settings[category]) return;
  const group = groups.find((g) => !g.account && g.id === club);
  if (
    group &&
    category === "loans" &&
    typeof data.event === "string" &&
    group.activity?.some((e) => e.id === data.event && e.kind.startsWith("loan_"))
  )
    return "/socio/" + group.slug + "/prestamo?request=" + encodeURIComponent(data.event);
  if (group && category === "payments" && typeof data.event === "string") {
    const event = group.activity?.find((e) => e.id === data.event);
    if (event && (event.kind === "receipt_registered" || event.kind === "payment_registered"))
      return (
        "/socio/" +
        group.slug +
        "/pagos?" +
        (event.kind === "receipt_registered" ? "receipt" : "payment") +
        "=" +
        encodeURIComponent(event.id)
      );
  }
  if (group) return `/socio/${group.slug}/${category === "loans" ? "prestamo" : "pagos"}`;
}

// Only the first appearance of a decision or a settled payment matters.
export function changes(groups: PanelGroup[], settings: Settings, baseline: string[] | null) {
  const known = new Set(baseline);
  const latest = new Set<string>();
  const alerts = new Map<string, { category: Topic; club: string; event: string; kind: string }>();
  for (const group of groups) {
    if (group.account) continue;
    for (const event of group.activity ?? []) {
      const category =
        event.kind === "payment_registered" || event.kind === "receipt_registered"
          ? "payments"
          : event.kind === "loan_approved" || event.kind === "loan_rejected"
            ? "loans"
            : null;
      if (!category) continue;
      const key = [group.id, event.kind, event.id].join("/");
      latest.add(key);
      if (baseline && settings[category] && !known.has(key) && !alerts.has(group.id + category))
        alerts.set(group.id + category, { category, club: group.id, event: event.id, kind: event.kind });
    }
  }
  return { keys: Array.from(new Set([...latest, ...known])).slice(0, 500), alerts: [...alerts.values()] };
}

export function publicNotice(kind: string) {
  switch (kind) {
    case "loan_approved":
      return { title: "Préstamo aprobado", body: "Revisa tus cuotas y fechas de pago." };
    case "loan_rejected":
      return { title: "Solicitud de préstamo rechazada", body: "Abre SOMA para revisar la respuesta." };
    case "receipt_registered":
      return { title: "Comprobante registrado", body: "Consulta cómo se aplicó tu pago." };
    default:
      return { title: "Pago registrado", body: "Consulta el desglose en SOMA." };
  }
}
