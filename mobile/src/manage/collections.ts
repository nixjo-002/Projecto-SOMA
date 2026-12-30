import type { CollectionMonth, Transfer, Services } from "./services";

export const reconciliation = {
  matched: "Conciliada",
  missing: "Falta el ingreso personal",
  voided: "El ingreso personal está anulado",
  recipient: "El destinatario es diferente",
  kind: "El movimiento personal no es un ingreso",
  amount: "El importe personal es diferente",
  date: "La fecha del ingreso es diferente",
} satisfies Record<Transfer["reconciliation"], string>;

export function orderTransfers(month: CollectionMonth, onlyIssues: boolean) {
  const issues = month.transfers.filter((t) => t.reconciliation !== "matched");
  return onlyIssues ? issues : [...issues, ...month.transfers.filter((t) => t.reconciliation === "matched")];
}

export function movementList(
  data: Pick<Services, "users" | "groups" | "events" | "plans">,
  month: CollectionMonth,
) {
  const users = new Map(data.users.map((u) => [u.id, u.name]));
  const groups = new Map(data.groups.map((g) => [g.id, g]));
  const plans = new Map(data.plans.map((p) => [p.code, p.title]));
  const events = new Map(data.events.map((e) => [e.id, e]));
  const payments = month.payments.flatMap((id) => {
    const e = events.get(id);
    if (!e || e.action !== "payment" || e.service === "group") return [];
    const name = users.get(e.target) ?? "Cliente sin ficha";
    const label = e.webChange === "upgrade" ? "Web proporcional" : (plans.get(e.plan) ?? e.plan);
    return [
      {
        key: "p/" + id,
        kind: "payment" as const,
        entry: e,
        day: e.recordedOn,
        cents: e.cents * (e.units ?? 1),
        name,
        label,
        search: [name, label, e.reference].join(" "),
        hasClient: users.has(e.target),
      },
    ];
  });
  const transfers = orderTransfers(month, false).map((t) => {
    const group = groups.get(t.groupId);
    const name = group?.name ?? "Grupo";
    return {
      key: "g/" + t.id,
      kind: "group" as const,
      entry: t,
      day: t.day,
      cents: t.cents,
      name,
      label: "Administración de grupo",
      search: [name, t.name, t.period, "administración de grupo"].join(" "),
      slug: group?.slug,
    };
  });
  return [...transfers, ...payments].sort((a, b) => b.day.localeCompare(a.day));
}
export function filterMovements(rows: ReturnType<typeof movementList>, filter: string) {
  return rows.filter(
    (x) =>
      filter === "all" ||
      (x.kind === "group"
        ? filter === "group" || (filter === "issues" && x.entry.reconciliation !== "matched")
        : filter === "plan/" + x.entry.plan),
  );
}
