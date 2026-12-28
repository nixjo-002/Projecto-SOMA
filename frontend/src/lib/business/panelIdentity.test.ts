// Copia de mobile/src/business/panelIdentity.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import { identityPayload, initials, palette, palettes } from "./panelIdentity";
it("usa la primera y última inicial sin romper nombres con tildes", () => {
  expect(initials("  Ángela del Río  ")).toBe("ÁR");
  expect(initials("Soma")).toBe("S");
  expect(palette("unknown").id).toBe("forest");
});
it("envía solo la imagen elegida y conserva el control de versión", () => {
  const old = { name: "Casa", theme: "forest", logo: "prev", revision: 4 };
  expect(identityPayload(old, " Casa ", "plum", "keep", "ignored", 2)).toEqual({
    name: "Casa",
    theme: "plum",
    revision: 4,
    action: "keep",
  });
  expect(identityPayload(old, "Casa", "berry", "catalog", "ignored", 2)).toMatchObject({ catalogVersion: 2 });
  expect(identityPayload(old, "Casa", "berry", "remove", "ignored")).not.toHaveProperty("logo");
  expect(identityPayload(null, "Casa", "berry", "upload", "logo")).toMatchObject({
    logo: "logo",
    revision: 0,
  });
  expect(() => identityPayload(old, "  ", "berry", "keep")).toThrow();
  expect(() => identityPayload(old, "Casa", "berry", "upload")).toThrow();
});
it("mantiene contraste para títulos blancos con todas las paletas", () => {
  for (const color of palettes.flatMap((p) => [p.color, p.deep])) {
    const [r, g, b] = color
      .slice(1)
      .match(/../g)!
      .map((hex) => parseInt(hex, 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    expect(1.05 / (0.05 + 0.2126 * r + 0.7152 * g + 0.0722 * b)).toBeGreaterThanOrEqual(4.5);
  }
});
