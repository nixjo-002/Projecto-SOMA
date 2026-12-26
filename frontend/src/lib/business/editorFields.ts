// Copia de mobile/src/business/editorFields.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { numberField } from "./model";

export class FieldIssue extends Error {
  constructor(
    readonly key: string,
    message: string,
  ) {
    super(message);
  }
}

export function requiredText(key: string, value = "") {
  if (!value.trim()) {
    throw new FieldIssue(key, key === "supplier" ? "Escribe el proveedor." : "Escribe el nombre.");
  }
  return value.trim();
}

export function readAmount(key: string, text = "", decimal = false, min = 1, max = 10000000) {
  try {
    return numberField(text, key, decimal, min, max);
  } catch {
    if (!decimal) throw new FieldIssue(key, `Usa un número entero entre ${min} y ${max}.`);
    if (!text.trim()) throw new FieldIssue(key, "Escribe el importe.");
    const value = Number(text.trim().replace(",", "."));
    const message =
      value < min / 100
        ? `El mínimo es $${(min / 100).toFixed(2)}.`
        : value > max / 100
          ? `El máximo es $${(max / 100).toFixed(2)}.`
          : "Escribe un importe con hasta dos decimales.";
    throw new FieldIssue(key, message);
  }
}
