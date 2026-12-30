export type Renewal = {
  webQuote?: import("../businessPricing").WebQuote | null;
  webUntil?: string | null;
  webChange?: string | null;
  upgradeEnd?: string | null;
  trial?: number | null;
  promo?: number;
  promoEnd?: string | null;
  previous: string;
  instructions?: string;
  instructionRevision?: number;
  grace?: number;
  plan: string;
  title: string;
  cents: number;
  months: number;
  revision: number;
  ends: string | null;
  accessUntil: string | null;
  days: number;
  reminder?: number;
  paused: boolean;
  pending: boolean;
  autoRenew?: boolean;
  courtesyRenewed?: boolean;
  renewed?: boolean;
  enrolled?: boolean;
  reason: string | null;
};
const date = (day: string) => day.split("-").reverse().join("/");
export function renewalStatus(p: Renewal, today: string) {
  if (p.previous === "0")
    return p.pending ? "Alta pendiente de aprobación." : "La vigencia comienza cuando SOMA aprueba tu pago.";
  if (p.paused) return "Servicio suspendido. Contacta con SOMA para reactivarlo.";
  if (!p.ends) return "Actualiza para consultar el vencimiento.";
  if (p.courtesyRenewed && p.days > 0) return "Cortesía renovada sin cobro hasta el " + date(p.ends) + ".";
  if (p.autoRenew)
    return p.days > 0
      ? "Cortesía mensual sin cobro. Próxima renovación el " + date(p.ends) + "."
      : "Renovación de cortesía en proceso.";
  if (p.trial && p.days > 0)
    return "Prueba de " + p.trial + " días. Termina el " + date(p.ends) + " sin cobro automático.";
  if (p.days > 0) {
    if (p.pending) return "Acceso vigente hasta el vencimiento del " + date(p.ends) + ".";
    if (p.days === 1) return "Último día del período. Vence mañana, " + date(p.ends) + ".";
    return p.days <= (p.reminder ?? 7)
      ? "Vence en " + p.days + " días · " + date(p.ends)
      : "Vence el " + date(p.ends);
  }
  if (p.accessUntil && p.accessUntil > today)
    return "En periodo de gracia. El acceso termina al comenzar el " + date(p.accessUntil) + ".";
  if (p.pending) return "Venció el " + date(p.ends) + ". Estamos revisando tu comprobante.";
  return "Venció el " + date(p.ends) + ". El servicio se reactivará al validar el pago.";
}
export function renewalRequest(p: Renewal, reference: string, proof: string) {
  return {
    plan: p.plan,
    previous: p.previous,
    ...(p.previous === "0" ? { instructionRevision: p.instructionRevision } : {}),
    revision: p.revision,
    months: p.months,
    cents: p.cents,
    reference: reference.trim(),
    proof,
  };
}

export function showRenewal(p: Renewal) {
  if (p.previous === "0") return p.pending || !!p.reason;
  if (p.autoRenew || p.courtesyRenewed) return !!p.courtesyRenewed || p.pending;
  return p.pending || !!(p.reason && p.upgradeEnd) || p.renewed || (!p.paused && p.days <= (p.reminder ?? 7));
}

export function canSubmit(p: Renewal) {
  return (
    !p.autoRenew &&
    !p.paused &&
    !p.pending &&
    (p.previous === "0" ? !!p.instructions?.trim() && !!p.instructionRevision : p.days <= 7)
  );
}
export function benefits(code: string) {
  if (code === "personal") return "Organiza ingresos, gastos y saldos personales.";
  if (code === "business")
    return "Gestiona productos, recetas, costos, compras y pedidos. Sin página pública.";
  return "Incluye toda la gestión de Mi negocio y una página web con tu marca, fotos y catálogo.";
}
