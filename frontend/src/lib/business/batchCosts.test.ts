// Copia de mobile/src/business/batchCosts.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import {
  serviceBreakdown,
  excludedServices,
  monthlyBatchOptions,
  defaultEstimate,
  profileTotals,
  estimateCosts,
  emptyEstimate,
  withoutUtilities,
} from "./batchCosts";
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
it("reparte agua, luz y gas sin alterar el perfil al ajustar una receta", () => {
  const profile = {
    revision: 1,
    values: {
      rate: "4.50",
      monthlyLight: "6",
      monthlyBatches: "40",
      water: "2",
      waterBatches: "40",
      refill: "3",
      batches: "20",
    },
  };
  const v = defaultEstimate(profile);
  expect(estimateCosts(v, 30)).toMatchObject({ labor: 225, electricity: 15, water: 5, gas: 15, extras: 35 });
  v.water = "8";
  expect(profileTotals(defaultEstimate(profile)).extras).toBe(35);
});
it("permite guardar solo el agua y avisa si falta el número de tandas", () => {
  const v = { ...emptyEstimate, water: "6", waterBatches: "40" };
  expect(profileTotals(v)).toMatchObject({ hourly: 0, extras: 15 });
  expect(() => profileTotals({ ...v, waterBatches: "" })).toThrow();
  expect(() => profileTotals({ ...v, waterBatches: "0" })).toThrow();
});

it("sugiere tandas según los días de producción y distingue servicios omitidos de costos pequeños", () => {
  expect(monthlyBatchOptions("20").map((i) => i.key)).toEqual(["20", "40", "60"]);
  expect(monthlyBatchOptions("32")).toEqual([]);
  expect(monthlyBatchOptions("")).toEqual([]);
  const v = { ...sample, monthlyLight: "12", monthlyBatches: "40", water: "0,01", waterBatches: "40" };
  expect(excludedServices(v)).toBe("gas");
  expect(excludedServices({ ...v, refill: "3", batches: "20" })).toBe("");
  expect(estimateCosts(v, 30)).toMatchObject({ hourly: 600, labor: 300, extras: 30 });
});
it("desglosa el costo por tanda y conserva las fracciones de centavo hasta la suma", () => {
  const v = {
    ...sample,
    monthlyLight: "12",
    monthlyBatches: "40",
    water: "6",
    waterBatches: "40",
    refill: "3",
    batches: "40",
  };
  expect(serviceBreakdown(v)).toEqual([
    { label: "Luz", cents: 30, batches: "40" },
    { label: "Agua", cents: 15, batches: "40" },
    { label: "Gas", cents: 7.5, batches: "40" },
  ]);
  expect(estimateCosts(v, 30)).toMatchObject({ labor: 300, extras: 53 });
  expect(serviceBreakdown(emptyEstimate)).toEqual([]);
});

it("excluye los servicios solo del montaje y conserva el trabajo y otros gastos", () => {
  const defaults = {
    ...sample,
    monthlyLight: "30", monthlyBatches: "60",
    water: "3", waterBatches: "60",
    refill: "3", batches: "20", other: "0.25",
  };
  expect(estimateCosts(withoutUtilities(defaults), 15)).toMatchObject({
    labor: 150, extras: 25, electricity: 0, water: 0, gas: 0,
  });
  expect(estimateCosts(defaults, 15).extras).toBe(95);
  const oven = {...emptyEstimate, bill: "20", kwh: "100", watts: "1000", minutes: "60", rate: "4"};
  expect(estimateCosts(withoutUtilities(oven), 15)).toMatchObject({ labor: 100, extras: 0 });
});
