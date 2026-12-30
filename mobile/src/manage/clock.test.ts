import { expect, it } from "vitest";
import { clockPath, clockReading, clockTarget, ecuadorParts } from "./clock";
import { managementLocation } from "../management";

it("conserva la fecha de Ecuador incluso al cambiar de año UTC", () => {
  expect(clockTarget("2026-12-31", "23:59")).toBe("2027-01-01T04:59:00.000Z");
  expect(ecuadorParts(Date.parse("2027-01-01T05:00Z"))).toEqual({ day: "2027-01-01", time: "00:00" });
  expect(clockTarget("2028-02-29", "00:00")).toBe("2028-02-29T05:00:00.000Z");
});
it("no confunde valores inválidos con una restauración", () => {
  expect(clockTarget("2027-02-29", "12:00")).toBeNull();
  for (const time of ["24:00", "01:60", "8:30", "", "12:3"])
    expect(clockTarget("2026-01-01", time)).toBeNull();
});
it("avanza ambos relojes desde la lectura del servidor", () => {
  const config = {
    realTime: "2027-01-01T04:59:50Z",
    systemTime: "2027-01-02T04:59:50Z",
    offset: 86400000,
    isSimulated: true,
    received: 3000,
  };
  expect(clockReading(config, 13000)).toEqual({
    real: { day: "2027-01-01", time: "00:00" },
    system: { day: "2027-01-02", time: "00:00" },
  });
});
it("conserva el acceso anterior al reloj en la navegación nativa", () => {
  const origin = "https://example.test";
  expect(managementLocation(origin + clockPath, origin)?.path).toBe(clockPath);
});
