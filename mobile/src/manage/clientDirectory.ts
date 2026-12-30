import { serviceState, type Services, type Customer, type Entry, type Review } from "./services";

export function clientDirectory(
  data: Pick<Services, "users" | "plans" | "events" | "pending" | "today" | "summary">,
) {
  const plans = new Map(data.plans.map((p) => [p.code, p]));

  function client(id: string, user?: Customer) {
    return {
      id,
      user,
      name: user?.name || "Cuenta no disponible",
      proofs: [] as Review[],
      latest: new Map<string, Entry>(),
    };
  }
  const people = new Map(data.users.map((u) => [u.id, client(u.id, u)]));
  // Keep orphaned proofs reachable even when the directory no longer contains the account.
  for (const p of data.pending) {
    if (!people.has(p.target)) people.set(p.target, client(p.target));
    people.get(p.target)!.proofs.push(p);
  }
  // The endpoint returns newest first, as in the subscription detail.
  for (const e of data.events) {
    const row = people.get(e.target);
    if (row && e.service !== "group" && !row.latest.has(e.service)) row.latest.set(e.service, e);
  }
  return Array.from(people.values(), ({ id, user, name, proofs, latest }) => {
    const services = Array.from(latest.values(), (e) => {
      const state = serviceState(data.today, e);
      const days = (Date.parse(e.ends) - Date.parse(data.today)) / 86400000;
      const status =
        !e.autoRenew && state === "Activo" && days <= (plans.get(e.plan)?.reminder ?? 7) ? "Vence pronto" : state;
      return {
        service: e.service,
        title:
          e.webUntil && e.webUntil > data.today
            ? "Gestión · Web hasta el " + e.webUntil.split("-").reverse().join("/")
            : (plans.get(e.plan)?.title ?? e.plan),
        status,
        attention: status === "En gracia" || status === "Vence pronto" || status === "Vencido",
        date: status === "En gracia" ? e.accessUntil : e.ends,
      };
    }).sort((a, b) => Number(b.attention) - Number(a.attention) || a.date.localeCompare(b.date));
    const priority = proofs.length
      ? 0
      : services.some((s) => s.attention)
        ? 1
        : services.length || user?.personal
          ? 2
          : 3;
    const search = [
      name,
      user?.phone,
      user?.cedula,
      ...services.flatMap((s) => [s.title, s.status]),
      ...proofs.flatMap((p) => [p.reference, plans.get(p.plan)?.title]),
      user?.personal ? "Finanzas personales" : "",
    ].join(" ");
    return { id, user, name, proofs, services, priority, search };
  }).sort(
    (a, b) =>
      a.priority - b.priority ||
      (a.priority === 1 ? a.services[0].date.localeCompare(b.services[0].date) : 0),
  );
}
