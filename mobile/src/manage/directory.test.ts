import { it, expect } from "vitest";
import { accountLabel, options, filterAccounts, selection, type Account } from "./directory";
const rows = [
  {
    name: "Vera - María",
    id: "a",
    active: true,
    profile: { telefono: "099", cedula: "1234" },
    groups: ["Futuro"],
    version: "v1",
  },
  {
    name: "Ríos - Juan",
    id: "b",
    active: false,
    profile: { telefono: "098", cedula: "9876" },
    groups: [],
    version: "v2",
  },
] as Account[];
it("filtra por cuenta y grupo sin perder el orden del nombre", () => {
  expect(filterAccounts(rows, "maria futuro", "active")).toEqual([rows[0]]);
  expect(filterAccounts(rows, "098", "inactive")).toEqual([rows[1]]);
  expect(filterAccounts(rows, "9876", "active")).toEqual([]);
  expect(selection(rows)).toEqual([
    { id: "a", version: "v1" },
    { id: "b", version: "v2" },
  ]);
});
it("solo ofrece relaciones recíprocas del catálogo", () => {
  const kinds = [
    { a: ["madre", "padre"], b: ["hija", "hijo"] },
    { a: ["hermana"], b: ["hermana"] },
  ];
  expect(options(kinds, "madre")).toEqual(["hija", "hijo"]);
  expect(options(kinds, "hijo")).toEqual(["madre", "padre"]);
  expect(options(kinds, "hermana")).toEqual(["hermana"]);
});
it("distingue cuentas con nombres iguales sin mostrar la cédula completa", () => {
  const other = { ...rows[1], name: rows[0].name };
  expect(accountLabel(rows[0])).not.toEqual(accountLabel(other));
  expect(accountLabel({ ...other, profile: { ...other.profile, cedula: "1234567890" } })).toBe(
    "Vera - María · •••• 7890",
  );
});
