// Web is billed once, including management. Compare only equivalent periods.
type Rate = { cents: number; months: number };
export function webExtra(management?: Rate, bundle?: Rate) {
  if (!management || !bundle || management.months !== bundle.months || bundle.cents < management.cents)
    return null;
  return bundle.cents - management.cents;
}

export type WebQuote = {
  kind: "upgrade" | "cancel" | "restore";
  plan: "business" | "web";
  today: string;
  ends: string;
  days: number;
  cents: number;
  renewal: number;
  months: number;
  revision: number;
};
export function webRequest(q: WebQuote, previous: string, reference: string, admin?: string) {
  return {
    plan: q.plan,
    months: q.months,
    revision: q.revision,
    previous,
    cents: q.renewal,
    today: q.today,
    webAction: q.kind,
    webAmount: q.cents,
    reference: q.kind === "upgrade" ? reference.trim() : "",
    ...(admin ? { target: admin, action: "payment", units: 1 } : {}),
  };
}
