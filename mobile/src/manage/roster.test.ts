import { it, expect } from "vitest";
import { heads, filterPeople, selectedTotal, toggle, type Person } from "./roster";
const ana: Person = {
  id: "a",
  name: "Pérez - Ana",
  status: "active",
  head: null,
  headName: null,
  manager: true,
  reason: null,
  extra: false,
  soma: false,
  mode: "own",
};
const rows = [
  ana,
  { ...ana, id: "b", name: "López - Juan", head: "a", manager: false, status: "suspended" },
  { ...ana, id: "c", head: "b", name: "Gómez - Luis" },
  { ...ana, id: "d", extra: true },
  { ...ana, id: "e", soma: true },
  { ...ana, id: "f", name: "Vera - José" },
];
it("evita vínculos circulares por varios niveles y excluye cuentas especiales", () => {
  expect(heads(rows, "a").map((p) => p.id)).toEqual(["f"]);
});
it("permite combinar búsqueda por nombres y estado", () => {
  expect(filterPeople(rows, "suspended", "juan lop").map((p) => p.id)).toEqual(["b"]);
  expect(filterPeople(rows, "manager", "juan")).toEqual([]);
});
it("suma solo lo elegido sin redondear por concepto", () => {
  const item = { period: "2027-01", label: "Cuota", key: "fee", amount: 0.1 };
  const options = [item, { ...item, key: "adminFee", amount: 0.2 }];
  const keys = ["fee", "adminFee"];
  expect(selectedTotal(options, keys)).toBe(0.3);
  expect(selectedTotal(options, toggle(keys, "adminFee"))).toBe(0.1);
});
