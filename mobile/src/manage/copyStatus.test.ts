import { expect, it } from "vitest";
import { copyStatus } from "./copyStatus";

it("al deslizar conserva la pantalla sin permitir cobros ni anunciar desconexión", () => {
  expect(copyStatus(null, true, true, false, "")).toEqual({ checking: true, verified: false, bannerAt: null });
});

it("al abrir o guardar espera la verificación aunque ya haya saldo", () => {
  for (const savedAt of [undefined, null, 123]) {
    expect(copyStatus(savedAt, false, false, false, "")).toEqual({ checking: true, verified: false, bannerAt: null });
  }
});

it("muestra la copia tras un fallo de red y solo permite cobrar tras recuperar el saldo", () => {
  expect(copyStatus(123, true, false, false, "")).toEqual({ checking: false, verified: false, bannerAt: 123 });
  expect(copyStatus(123, true, true, false, "").verified).toBe(false);
  expect(copyStatus(null, true, false, false, "").verified).toBe(true);
});

it("bloquea los cobros sin sesión en línea, sin datos o con error", () => {
  expect(copyStatus(123, false, false, true, "").bannerAt).toBe(123);
  expect(copyStatus(null, true, false, true, "").verified).toBe(false);
  expect(copyStatus(undefined, true, false, false, "").verified).toBe(false);
  expect(copyStatus(null, true, false, false, "Error").verified).toBe(false);
});
