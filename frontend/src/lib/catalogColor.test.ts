import { expect, it } from "vitest";
import { catalogColor } from "./catalogColor";
it("conserva los tonos oscuros y adapta colores claros a botones de texto blanco", () => {
  expect(catalogColor("#283C70")).toEqual({
    "--brand": "#283C70",
    "--brand-text": "#fff",
    "--accent": "#283c70",
  });
  const lemon = catalogColor("#FFF455");
  expect(lemon["--brand-text"]).toBe("#000");
  expect(lemon["--accent"]).not.toBe("#fff455");
  expect(catalogColor("red")).toEqual({});
});
