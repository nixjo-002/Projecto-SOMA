import { campaign, planTerms, type Plan } from "./services";

export function welcomeOffer(plan: Plan, today: string) {
  if (!plan.promo || !plan.promo_end || plan.promo_end < today) return null;
  return {
    first: plan.cents - plan.promo,
    discount: plan.promo,
    through: plan.promo_end,
    days: 1 + (Date.parse(plan.promo_end) - Date.parse(today)) / 86400000,
  };
}

export function previewPlan(
  today: string,
  price: string,
  months: string,
  grace: string,
  reminder: string,
  promote: boolean,
  amount: string,
  days: string,
) {
  const base = planTerms(price, months, grace, reminder);
  if (!base) return null;
  const sale = campaign(today, base.cents, promote ? amount : "", promote ? days : "");
  if (!sale || (promote && !sale.promo)) return null;
  return { ...base, ...sale, first: base.cents - sale.promo };
}

type Conditions = Pick<Plan, "cents" | "months" | "grace" | "reminder" | "promo" | "promo_end">;
export function planChanges(before: Conditions, after: Conditions, money: (cents: number) => string) {
  function fields(p: Conditions) {
    const days = (n: number) => (n === 1 ? "1 día" : n + " días");
    return {
      Tarifa: money(p.cents) + " por " + (p.months === 1 ? "1 mes" : p.months + " meses"),
      Aviso: days(p.reminder ?? 7) + " antes",
      Gracia: p.grace ? days(p.grace) : "Sin gracia",
      "Primer pago":
        p.promo && p.promo_end
          ? money(p.cents - p.promo) + " hasta el " + p.promo_end.split("-").reverse().join("/")
          : "Sin oferta",
    };
  }
  const a = fields(before),
    b = fields(after);
  return (Object.keys(a) as (keyof typeof a)[])
    .filter((k) => a[k] !== b[k])
    .map((k) => ({ label: k, value: a[k] + " → " + b[k] }));
}
