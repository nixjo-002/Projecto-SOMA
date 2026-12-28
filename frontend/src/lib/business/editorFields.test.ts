// Copia de mobile/src/business/editorFields.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import { FieldIssue, readAmount, requiredText } from "./editorFields";

it("identifica el campo obligatorio y conserva el texto sin espacios exteriores", () => {
  expect(requiredText("name", "  Trufas  ")).toBe("Trufas");
  expect(() => requiredText("supplier", " ")).toThrow("Escribe el proveedor.");
});

it("distingue un precio ausente, cero y decimales de más", () => {
  for (const [text, message] of [
    ["", "Escribe el importe."],
    ["0", "El mínimo es $0.01."],
    ["2,345", "Escribe un importe con hasta dos decimales."],
    ["100001", "El máximo es $100000.00."],
  ]) {
    expect(() => readAmount("price", text, true)).toThrow(
      expect.objectContaining({
        key: "price",
        message,
      }),
    );
  }
});

it("mantiene centavos, empaque gratuito y límites de margen", () => {
  expect(readAmount("price", "1,05", true)).toBe(105);
  expect(readAmount("packaging", "0", true, 0)).toBe(0);
  expect(readAmount("goal", "0", false, 0, 99)).toBe(0);
  expect(() => readAmount("goal", "100", false, 0, 99)).toThrow(FieldIssue);
  expect(() => readAmount("size", "1.5")).toThrow(FieldIssue);
});
