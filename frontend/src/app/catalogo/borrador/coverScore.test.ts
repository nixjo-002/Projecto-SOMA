import { it, expect } from "vitest";
import { coverScore } from "./coverScore";
it("prefers visible detail to flat, clipped or heavily cropped images", () => {
  const sample = (a: number, b: number, aspect = 1) =>
    coverScore(
      Uint8ClampedArray.from({ length: 256 }, (_, i) => (i % 4 === 3 ? 255 : Math.floor(i / 8) % 2 ? a : b)),
      8,
      aspect,
    );
  const clear = sample(60, 150);
  expect(clear).toBeGreaterThan(sample(80, 84));
  expect(clear).toBeGreaterThan(sample(0, 255));
  expect(clear).toBeGreaterThan(sample(60, 150, 3));
});
