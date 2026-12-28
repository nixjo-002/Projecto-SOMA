import { expect, it } from "vitest";
import { availableModules, visibleTabs, type ServiceCatalog } from "./serviceNavigation";
import type { Renewal } from "./renewals";

const empty = { plans: [], today: "2026-12-27" };
function tabs(catalog?: ServiceCatalog, groups = 0, managed = 0, offline = false, saved = false) {
  return visibleTabs(availableModules(catalog, groups, managed, offline, saved)).map(([, label]) => label);
}
it("conserva Inicio y Perfil durante la carga y sin servicios", () => {
  expect(tabs()).toEqual(["Inicio", "Perfil"]);
  expect(tabs({ ...empty, offers: [{ plan: "personal", pending: true } as Renewal] })).toEqual([
    "Inicio",
    "Perfil",
  ]);
});
it("incluye grupos propios o a cargo sin duplicarlos", () => {
  for (const [groups, managed] of [
    [1, 0],
    [0, 1],
    [1, 1],
  ])
    expect(tabs(empty, groups, managed)).toEqual(["Inicio", "Grupos", "Perfil"]);
});
it("respeta los permisos del servidor incluso para cuentas anteriores a la tienda", () => {
  for (const personal of [true, false])
    for (const business of [true, false]) {
      expect(tabs({ ...empty, access: { personal, business } }, 1)).toEqual([
        "Inicio",
        "Grupos",
        ...(personal ? ["Finanzas"] : []),
        ...(business ? ["Mi negocio"] : []),
        "Perfil",
      ]);
    }
});
it("reconoce planes vigentes y prórrogas en servidores anteriores", () => {
  const plan = { plan: "web", previous: "42", accessUntil: "2026-12-28", pending: true } as Renewal;
  expect(tabs({ ...empty, plans: [plan] })).toContain("Mi negocio");
  for (const change of [{ paused: true }, { previous: "0" }, { accessUntil: empty.today }]) {
    expect(tabs({ ...empty, plans: [{ ...plan, ...change }] })).not.toContain("Mi negocio");
  }
  expect(tabs({ ...empty, plans: [plan], access: { personal: false, business: false } })).not.toContain(
    "Mi negocio",
  );
});
it("sin conexión ofrece solo grupos guardados y finanzas disponibles localmente", () => {
  const data = { ...empty, access: { personal: true, business: true } };
  expect(tabs(data, 1, 0, true, true)).toEqual(["Inicio", "Grupos", "Finanzas", "Perfil"]);
  expect(tabs(data, 0, 0, true, false)).toEqual(["Inicio", "Perfil"]);
});
