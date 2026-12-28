import { describe, expect, it } from "vitest";
import { brand, control } from "./brand";

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(offset => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

function contrast(a: string, b: string) {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

describe("Controles de SOMA", () => {
  it("mantiene legibles etiquetas, avisos y bordes en las dos superficies", () => {
    for (const background of [brand.paper, brand.surface]) {
      for (const color of [brand.ink, brand.muted, brand.danger, brand.forest]) {
        expect(contrast(color, background)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(brand.fieldLine, background)).toBeGreaterThanOrEqual(3);
    }
  });

  it("mantiene contraste en las acciones y reserva espacio para el toque", () => {
    expect(contrast(brand.muted, brand.inactive)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(brand.goldSoft, brand.forest)).toBeGreaterThanOrEqual(3);
    for (const height of Object.values(control)) expect(height).toBeGreaterThanOrEqual(48);
  });
});
