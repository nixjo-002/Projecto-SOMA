import { expect, it } from "vitest";
import { groupTabs, managementPanels } from "./management";
import { visibleTabs } from "./member/serviceNavigation";
import { barOrder, dragSlot, memberEntry, moved, ordered, parseOrders, rememberOrder } from "./tabOrder";

it("mantiene Caja y Grupos al inicio hasta personalizar cada barra", () => {
  expect(ordered(groupTabs("sol", true).map(t => t.id), barOrder("manage", {}))[0]).toBe("pagos");
  expect(ordered(managementPanels.map(t => t.id), barOrder("admin", {}))[0]).toBe("groups");
});

it("inserta en ambos sentidos, limita los extremos y conserva las otras posiciones", () => {
  const tabs = ["pagos", "prestamos", "reportes", "config"];
  expect(moved(tabs, 1, dragSlot(1, -180, 360, 4))).toEqual(["prestamos", "pagos", "reportes", "config"]);
  expect(moved(tabs, 0, dragSlot(0, 380, 360, 4))).toEqual(["prestamos", "reportes", "config", "pagos"]);
  expect(dragSlot(2, -44, 360, 4)).toBe(2);
  expect(dragSlot(2, -45, 360, 4)).toBe(1);
  expect(tabs[0]).toBe("pagos");
});

it("no habilita préstamos ni servicios ocultos por una preferencia", () => {
  const ids = groupTabs("sol", false).map(t => t.id);
  expect(ordered(ids, ["prestamos", "config", "config"])).toEqual(["config", "overview", "pagos", "reportes"]);
  const main = visibleTabs({ negocio: false, grupos: true, finanzas: false }).map(([id]) => id);
  expect(ordered(main, ["negocio", "finanzas", "grupos"])).toEqual(["grupos", "index", "perfil"]);
});

it("recupera la posición de servicios reactivados y añade nuevos destinos", () => {
  const saved = rememberOrder(["negocio", "index", "grupos"], ["grupos", "index", "perfil"]);
  expect(saved).toEqual(["negocio", "grupos", "index", "perfil"]);
  expect(ordered(["grupos", "negocio", "finanzas"], saved)).toEqual(["negocio", "grupos", "finanzas"]);
});

it("valida preferencias locales y separa las vistas de socio y administración", () => {
  const saved = parseOrders('{"member":["pagos","pagos"],"admin":[1],"other":["foo"],"manage":["prestamos"]}');
  expect(saved).toEqual({ member: ["pagos"], manage: ["prestamos"] });
  expect(memberEntry("sol", saved.member)).toBe("/socio/sol/pagos");
  expect(memberEntry("luna", ["index"])).toBe("/socio/luna");
  expect(parseOrders("no json")).toEqual({});
});
