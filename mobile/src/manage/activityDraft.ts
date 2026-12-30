export type Member = { id: string; name: string };
export type Terms = { quantity: string; price: string };
export type Draft = Record<string, Partial<Terms>>;
export const decimal = (v: string) =>
  /^\d{1,7}([.,]\d{1,2})?$/.test(v.trim()) ? Number(v.replace(",", ".")) : NaN;
export function assignments(people: Member[], selected: Draft, common: Terms) {
  return people
    .filter((m) => selected[m.id])
    .map((m) => {
      const r = selected[m.id];
      return {
        memberId: m.id,
        quantity: decimal(r.quantity ?? common.quantity),
        pricePerUnit: decimal(r.price ?? common.price),
      };
    });
}
export function selectVisible(selected: Draft, people: Member[]) {
  const next = { ...selected };
  const remove = people.every((m) => next[m.id]);
  for (const m of people) {
    if (remove) delete next[m.id];
    else next[m.id] ??= {};
  }
  return next;
}
