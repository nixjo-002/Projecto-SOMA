import { expect, it } from "vitest";
import { looks, originalPhoto, photoQuery } from "./photoEdit";
it("conserva la foto original y separa el acabado del encuadre", () => {
  expect(photoQuery(originalPhoto)).toBe("");
  const edit = { ...originalPhoto, zoom: 130, x: -40, fit: true };
  for (const { label, ...preset } of looks) {
    const query = photoQuery({ ...edit, ...preset });
    expect(query).toContain("&zoom=130&x=-40");
    expect(query).toContain("&auto=1&fit=1");
    expect(query).not.toContain(label);
  }
});
