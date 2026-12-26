import { expect, it } from "vitest";
import { changeLabel, comparePrice, currentIds, offerHistory } from "./offerHistory";
import { categories, findIcons, knownIcon, labels } from "./itemMatching";

const old = {
  id: "a",
  name: "Cacao",
  unit: "g",
  supplier: "Valle",
  size: 500,
  cents: 200,
  created_at: "2026-12-01",
};
const updated = { ...old, id: "b", name: "cacao", supplier: "VALLE", cents: 450, created_at: "2026-12-03" };
const other = { ...old, id: "c", size: 1000, cents: 800, supplier: "Sierra", created_at: "2026-12-02" };
it("ordena por el costo comparable y conserva el historial de cada presentación", () => {
  const input = [old, updated, other];
  const [group] = offerHistory(input);
  expect(group.newest).toEqual(updated);
  expect(group.lines).toEqual([
    { current: other, previous: [] },
    { current: updated, previous: [old] },
  ]);
  expect(currentIds(input)).toEqual(new Set(["b", "c"]));
  expect(input[0]).toBe(old);
});
it("separa las unidades y respeta distintas presentaciones del mismo proveedor", () => {
  const groups = offerHistory([old, { ...other, supplier: "Valle" }, { ...old, id: "d", unit: "ml" }]);
  expect(groups.map((g) => g.lines.length).sort()).toEqual([1, 2]);
});
it("reconoce empates y compara sin redondear a centavos", () => {
  expect(comparePrice(updated, { ...other, cents: 900 })).toBe(0);
  expect(comparePrice({ ...old, size: 100000 }, { ...old, size: 100001 })).toBeGreaterThan(0);
});
it("indica sentido y magnitud de los cambios", () => {
  expect(changeLabel(396, 360)).toBe("Subió 10 %");
  expect(changeLabel(360, 400)).toBe("Bajó 10 %");
  expect(changeLabel(360, 360)).toBe("Sin cambios");
  expect(changeLabel(9999, 10000)).toBe("Bajó menos del 0,1 %");
});
it("cada ilustración aparece una sola vez y acepta alias y tildes", () => {
  expect(Object.values(categories).flat().sort()).toEqual(Object.keys(labels).sort());
  expect(findIcons("cacao", "Todos")).toEqual(["chocolate"]);
  expect(findIcons("CAFE", "Despensa")).toEqual(["coffee"]);
  expect(findIcons("cacao", "Frescos")).toEqual([]);
  expect(findIcons("frutillas", "Todos")).toEqual(["berry"]);
});
it("ignora claves incompatibles", () => {
  expect(knownIcon("box")).toBe("box");
  for (const key of [null, undefined, "constructor", "__proto__", "v2"])
    expect(knownIcon(key)).toBeUndefined();
});
