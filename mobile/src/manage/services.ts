export type Plan = {
  code: string;
  title: string;
  service: string;
  cents: number;
  months: number;
  revision: number;
  grace: number;
  reminder?: number;
  promo?: number;
  promo_end?: string | null;
};
export type Entry = {
  autoRenew?: boolean;
  automatic?: boolean;
  webQuote?: import("../businessPricing").WebQuote | null;
  webUntil?: string | null;
  webChange?: string | null;
  upgradeEnd?: string | null;
  id: string;
  target: string;
  plan: string;
  service: string;
  actor?: string;
  trial?: number | null;
  discount?: number;
  reason?: string | null;
  action: "courtesy" | "pause" | "resume" | "payment";
  ends: string;
  accessUntil: string;
  cents: number;
  recordedOn: string;
  units?: number;
  reference: string | null;
};
export type Review = {
  upgradeEnd?: string | null;
  enrollment?: boolean;
  id: string;
  target: string;
  plan: string;
  reference: string;
  cents: number;
  months: number;
};
export type Customer = {
  id: string;
  name: string;
  cedula: string;
  active: boolean;
  phone: string | null;
  personal: boolean | null;
  memberships: { id: string; status: string | null; admin: boolean }[];
};
export type Transfer = {
  id: string;
  groupId: string;
  name: string;
  day: string;
  cents: number;
  period: string;
  reconciliation: "matched" | "voided" | "missing" | "recipient" | "kind" | "amount" | "date";
  paid: number;
  coveredSavings: number;
  coveredFund: number;
  outstanding: number;
};
export type CollectionMonth = {
  month: string;
  total: number;
  groups: number;
  individual: number;
  amounts: Record<string, number>;
  matched: number;
  flagged: number;
  transfers: Transfer[];
  payments: string[];
};
export type Services = {
  settings: { instructions: string; revision: number };
  collections: CollectionMonth[];
  changes: {
    day: string;
    revision: number;
    actor: string;
    before: Plan;
    after: Plan;
    plan: string;
  }[];
  today: string;
  users: Customer[];
  groups: {
    id: string;
    slug: string | null;
    name: string;
    cycle_year: number;
    enabled: boolean;
    amount: string | null;
  }[];
  plans: Plan[];
  events: Entry[];
  pending: Review[];
  payouts: Transfer[];
  summary: {
    forecast: number;
    total: number;
    individual: number;
    groups: number;
    amounts: Record<string, number>;
    active: number;
    paused: number;
    grace: number;
    expired: number;
    due: {
      target: string;
      plan: string;
      ends: string;
      accessUntil: string;
      status: string;
    }[];
  };
};

export function serviceState(today: string, last?: Entry) {
  if (!last) return "Sin contrato registrado";
  if (last.accessUntil <= today) return "Vencido";
  if (last.action === "pause") return "Pausado";
  return last.ends <= today ? "En gracia" : "Activo";
}

export function paymentOptions(plans: Plan[], today: string, last?: Entry) {
  return plans.filter((p) => !last || last.ends <= today || p.code === last.plan);
}

export function serviceChange(
  target: string,
  today: string,
  plan: Plan,
  last: Entry | undefined,
  action: Entry["action"],
  reference = "",
) {
  return {
    target,
    today,
    plan: plan.code,
    months: plan.months,
    revision: plan.revision,
    cents: plan.cents,
    units: 1,
    previous: last?.id ?? "0",
    action,
    reference: reference.trim(),
  };
}

export function parsePrice(value: string) {
  const match = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!match) return 0;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents <= 10000000 ? cents : 0;
}
export function planTerms(price: string, months: string, grace: string, reminder: string) {
  const cents = parsePrice(price);
  if (
    !cents ||
    ![months, grace, reminder].every((s) => /^\d{1,2}$/.test(s)) ||
    +months < 1 ||
    +months > 36 ||
    +grace > 30 ||
    +reminder < 1 ||
    +reminder > 30
  )
    return null;
  return { cents, months: +months, grace: +grace, reminder: +reminder };
}
export type Offer = "standard" | "discount" | "courtesy";
export function benefit(mode: Offer, price: number, amount: string, why: string) {
  if (mode === "standard") return { discount: 0, reason: "" };
  const discount = mode === "courtesy" ? price : parsePrice(amount);
  if (!why.trim() || !discount || (mode === "discount" && discount >= price)) return null;
  return { discount, reason: why.trim() };
}

export function campaign(today: string, cents: number, amount: string, duration: string) {
  if (!amount.trim() && !duration.trim()) return { promo: 0, promoDays: 0, promo_end: null };
  const promo = parsePrice(amount);
  if (!promo || promo >= cents || !/^\d{1,3}$/.test(duration) || +duration < 1 || +duration > 365)
    return null;
  return {
    promo,
    promoDays: +duration,
    promo_end: new Date(Date.parse(today) + (+duration - 1) * 86400000).toISOString().slice(0, 10),
  };
}

export function conversions(events: Entry[], code: string) {
  const trials = new Set<string>();
  const paid = new Set<string>();
  for (const e of events) {
    if (e.plan !== code) continue;
    if (e.trial) trials.add(e.target);
    if (e.action === "payment") paid.add(e.target);
  }
  const converted = [...trials].filter((id) => paid.has(id)).length;
  return {
    trials: trials.size,
    converted,
    percent: trials.size ? Math.round((100 * converted) / trials.size) : null,
  };
}
