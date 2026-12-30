import { expect, it } from "vitest";
import { clientDirectory } from "./clientDirectory";
import type { Entry, Services } from "./services";
const event: Entry = {
  id: "4",
  target: "a",
  plan: "web",
  service: "business",
  ends: "2026-12-25",
  accessUntil: "2026-12-29",
  action: "payment",
  cents: 750,
  recordedOn: "2026-11-25",
  reference: "abc",
};
const proof = { id: "1", target: "a", plan: "web", reference: "REF88", cents: 750, months: 1 };
const data = {
  today: "2026-12-26",
  users: ["b", "c", "a"].map((id) => ({
    id,
    name: id,
    cedula: "123",
    phone: "099",
    active: true,
    memberships: [],
    personal: id === "c",
  })),
  plans: [
    { code: "web", service: "business", title: "Con web", months: 1, cents: 750, revision: 1, grace: 4 },
  ],
  events: [event, { ...event, id: "3", plan: "basic" }, { ...event, id: "2", service: "group" }],
  pending: [],
  summary: {
    due: [{ ...event, status: "En gracia" }],
    forecast: 0,
    total: 0,
    individual: 0,
    groups: 0,
    amounts: {},
    active: 0,
    paused: 0,
    expired: 0,
    grace: 1,
  },
} satisfies Parameters<typeof clientDirectory>[0];
it("shows only the latest individual plan with its actual grace deadline", () => {
  const rows = clientDirectory(data);
  expect(rows.map((x) => x.id)).toEqual(["a", "c", "b"]);
  expect(rows[0].services).toEqual([
    { title: "Con web", status: "En gracia", date: event.accessUntil, attention: true, service: "business" },
  ]);
  expect(rows[1].search).toContain("Finanzas personales");
});
it("keeps all proofs and subscriptions together, including a renewal that is already due", () => {
  const pending: Services["pending"] = [proof, { ...proof, id: "2", plan: "personal" }];
  const rows = clientDirectory({
    ...data,
    pending,
    events: [event, { ...event, service: "personal", plan: "personal" }],
  });
  expect(rows).toHaveLength(3);
  expect(rows[0]).toMatchObject({ priority: 0, proofs: pending });
  expect(rows[0].services).toHaveLength(2);
  expect(rows[0].search).toContain("REF88");
});
it("preserves review when the account is missing", () => {
  const [row] = clientDirectory({ ...data, pending: [{ ...proof, target: "missing" }] });
  expect(row.user).toBeUndefined();
  expect(row.proofs[0].id).toBe("1");
});
it("respeta el aviso configurado aunque sea distinto de la ventana de cobro", () => {
  const active = { ...data, today: "2026-12-15", summary: { ...data.summary, due: [] } };
  const rows = (reminder: number) =>
    clientDirectory({ ...active, plans: [{ ...active.plans[0], reminder }] });
  expect(rows(10)[0].services[0]).toMatchObject({ attention: true, status: "Vence pronto" });
  expect(rows(9).find((x) => x.id === "a")?.services[0]).toMatchObject({
    attention: false,
    status: "Activo",
  });
});
