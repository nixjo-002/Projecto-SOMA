export type Renewal = {
  previous: string;
  plan: string;
  title: string;
  cents: number;
  months: number;
  revision: number;
  ends: string;
  accessUntil: string;
  days: number;
  reminder?: number;
  paused: boolean;
  pending: boolean;
  renewed?: boolean;
  reason: string | null;
};
const date = (day: string) => day.split("-").reverse().join("/");
export function renewalStatus(p: Renewal, today: string) {
  if (p.paused) return "Servicio suspendido. Contacta con SOMA para reactivarlo.";
  if (p.days > 0) return "Renovación el " + date(p.ends);
  if (p.accessUntil > today)
    return "En periodo de gracia. El acceso termina al comenzar el " + date(p.accessUntil) + ".";
  return "Venció el " + date(p.ends) + ". El servicio se reactivará al validar el pago.";
}
export function renewalRequest(p: Renewal, reference: string, proof: string) {
  return {
    plan: p.plan,
    previous: p.previous,
    revision: p.revision,
    months: p.months,
    cents: p.cents,
    reference: reference.trim(),
    proof,
  };
}

export function showRenewal(p: Renewal) {
  return p.pending || p.renewed || (!p.paused && p.days <= (p.reminder ?? 7));
}
