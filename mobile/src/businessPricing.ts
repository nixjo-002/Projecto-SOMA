// Web is billed once, including management. Compare only equivalent periods.
type Rate = { cents: number; months: number };
export function webExtra(management?: Rate, bundle?: Rate) {
  if (!management || !bundle || management.months !== bundle.months || bundle.cents < management.cents)
    return null;
  return bundle.cents - management.cents;
}
