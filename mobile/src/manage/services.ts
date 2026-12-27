export type Plan = {
  code: string;
  title: string;
  service: string;
  cents: number;
  months: number;
  revision: number;
  grace: number;
};
export type Entry = {
  id: string;
  target: string;
  plan: string;
  service: string;
  action: "pause" | "resume" | "payment";
  ends: string;
  accessUntil: string;
  cents: number;
  recordedOn: string;
  reference: string | null;
};
export type Review = {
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
export type Services = {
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
  payouts: { groupId: string; name: string; day: string; cents: number; period: string }[];
  summary: {
    total: number;
    individual: number;
    groups: number;
    amounts: Record<string, number>;
    active: number;
    paused: number;
    grace: number;
    expired: number;
    due: { target: string; plan: string; ends: string; accessUntil: string; status: string }[];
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
