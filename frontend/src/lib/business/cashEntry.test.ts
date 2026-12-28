// Copia de mobile/src/business/cashEntry.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import { cashEntry } from "./cashEntry";

it("muestra los efectos del movimiento sin otra pantalla para un saldo suficiente", () => {
  expect(cashEntry("deposit", "2,51", 1000, 500)).toMatchObject({ cents: 251, after: 1251, review: false });
  expect(cashEntry("expense", "1.30", 1000, 500)).toMatchObject({ after: 870, review: false });
  expect(cashEntry("bill", "15", 1000, 500)).toMatchObject({ after: 1000, review: false });
  expect(cashEntry("withdrawal", "5", 1000, 500)).toMatchObject({ after: 500, review: false });
});
it("distingue abonos parciales y totales, y bloquea el exceso", () => {
  expect(cashEntry("payment", "3.20", 1000, 0, 500)).toMatchObject({
    after: 680,
    outstanding: 180,
    review: false,
  });
  expect(cashEntry("payment", "5", 1000, 0, 500)).toMatchObject({ after: 500, outstanding: 0 });
  expect(cashEntry("payment", "5.01", 1000, 0, 500).error).toContain("deuda");
});
it("conserva revisión si falta dinero, se compromete una reserva o puede duplicarse un gasto", () => {
  expect(cashEntry("expense", "5", 499, 0).review).toBe(true);
  expect(cashEntry("payment", "5", 400, 0, 500).review).toBe(true);
  expect(cashEntry("expense", "1", 1000, 500, undefined, true).review).toBe(true);
  expect(cashEntry("withdrawal", "5.01", 1000, 500).review).toBe(true);
  expect(cashEntry("withdrawal", "10.01", 1000, 500).error).toContain("saldo");
  expect(cashEntry("deposit", "1", -500, 0).review).toBe(false);
});
it("no habilita el registro de importes incompletos o inválidos", () => {
  for (const amount of ["", "0", "-3", "1,", "1.001", "10x"]) {
    expect(cashEntry("expense", amount, 1000, 500).cents).toBeUndefined();
  }
});
