import { it, expect } from "vitest";
import { assignments, decimal, selectVisible } from "./activityDraft";
it("respeta las excepciones y la selección al buscar socios", () => {
  const people = [
    { id: "a", name: "Ana" },
    { id: "b", name: "Juan" },
  ];
  const selected = selectVisible({ a: { price: "0,50" } }, people);
  expect(assignments(people, selected, { price: "1", quantity: "2" })).toEqual([
    { memberId: "a", quantity: 2, pricePerUnit: 0.5 },
    { memberId: "b", quantity: 2, pricePerUnit: 1 },
  ]);
  expect(selectVisible(selected, [people[1]])).toEqual({ a: { price: "0,50" } });
});
it("rechaza formatos ambiguos y decimales adicionales", () => {
  for (const v of ["", "2,300", "2.01.2", "-4", "1e2"]) expect(decimal(v)).toBeNaN();
  expect(decimal("0,25")).toBe(0.25);
});
