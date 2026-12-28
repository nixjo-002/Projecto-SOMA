// Copia de mobile/src/business/purchaseReview.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { it, expect } from "vitest";
import { blankLine } from "./invoice";
import { nextPending, entryLabel, stockAmount } from "./purchaseReview";

it("omite ingredientes confirmados y vuelve al principio sin repetir el actual", () => {
  const lines = [blankLine(), { ...blankLine(), approved: true }, blankLine()];
  expect(nextPending(lines)).toBe(0);
  expect(nextPending(lines, 0)).toBe(2);
  expect(nextPending(lines, 2)).toBe(0);
  lines[0].approved = true;
  expect(nextPending(lines, 2)).toBe(-1);
  expect(nextPending([])).toBe(-1);
});
it("muestra el contenido total de los paquetes sin cambiar las unidades almacenadas", () => {
  const line = { ...blankLine(), packs: "3", size: "500", unit: "g" };
  expect(entryLabel(line)).toBe("1,5 kg");
  expect(entryLabel({ ...line, unit: "ml" })).toBe("1,5 L");
  expect(entryLabel({ ...line, unit: "" })).toBe("");
  expect(entryLabel({ ...line, packs: "0" })).toBe("");
  expect(stockAmount(1, "u")).toBe("1 unidad");
  expect(stockAmount(12, "u")).toBe("12 unidades");
  expect(stockAmount(250, "g")).toBe("250 g");
});
