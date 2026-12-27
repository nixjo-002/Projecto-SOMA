import { expect, it } from "vitest";
import { estimateCosts, emptyEstimate } from "./batchCosts";
const sample = { ...emptyEstimate, goal: "600", hours: "5", days: "20" };
it("usa solo los minutos activos y reparte luz y gas por tanda", () => {
  expect(
    estimateCosts(
      {
        ...sample,
        bill: "18",
        kwh: "150",
        watts: "1500",
        minutes: "40",
        refill: "3",
        batches: "20",
        other: "0,25",
      },
      30,
    ),
  ).toMatchObject({ hourly: 600, labor: 300, extras: 52 });
});
it("redondea al final y permite omitir bloques completos", () => {
  expect(estimateCosts({ ...emptyEstimate, refill: "1", batches: "3" }, 0)).toMatchObject({
    hourly: 0,
    extras: 33,
  });
  expect(estimateCosts(sample, 20).labor).toBe(200);
});
it("rechaza secciones incompletas, jornadas imposibles y divisores cero", () => {
  for (const patch of [
    { kwh: "300" },
    { batches: "0", refill: "3" },
    { hours: "25" },
    { days: "32" },
    { goal: "" },
  ])
    expect(() => estimateCosts({ ...sample, ...patch }, 30)).toThrow();
});
it("reutiliza la hora y reparte solo la luz del negocio", () => {
  const value = { ...emptyEstimate, rate: "4,50", monthlyLight: "12", monthlyBatches: "40" };
  expect(estimateCosts(value, 30)).toMatchObject({ hourly: 450, labor: 225, extras: 30 });
  expect(() => estimateCosts({ ...value, monthlyBatches: "0" }, 30)).toThrow();
});
