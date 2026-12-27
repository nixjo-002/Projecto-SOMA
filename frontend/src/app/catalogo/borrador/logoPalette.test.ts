import { expect, it } from "vitest";
import { logoPalette } from "./logoPalette";
import { catalogColor } from "../../../lib/catalogColor";
it("ignores transparent pixels and white margins and groups nearby tones", () => {
  expect(
    logoPalette(
      new Uint8ClampedArray([
        0, 0, 0, 0, 255, 255, 255, 255, 200, 20, 50, 255, 202, 22, 52, 255, 10, 10, 10, 255,
      ]),
    ).colors,
  ).toEqual(["#c91533", "#0a0a0a"]);
});
it("keeps a white symbol visible and leaves the theme color available", () => {
  expect(logoPalette(new Uint8ClampedArray([255, 255, 255, 255]))).toEqual({
    colors: [],
    background: "dark",
  });
});
it("uses dark text on pale logo colors and a deeper accent for white labels", () => {
  const color = catalogColor("#ffeedd");
  expect(color["--brand-text"]).toBe("#000");
  expect(color["--accent"]).not.toBe("#ffeedd");
});
