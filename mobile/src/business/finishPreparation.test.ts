import { expect, it } from "vitest";
import { finishPreparation } from "./finishPreparation";
import type { Run } from "./inventory";

const run: Run = {
  estimated: 1500,
  packaging: 125,
  extraCost: 80,
  steps: [
    {
      recipe: "cream",
      name: "Crema",
      revision: 1,
      required: 9,
      fresh: 9,
      batches: 1,
      produced: 12,
      active: 30,
      extras: 47,
      supplies: [],
    },
  ],
};

it("espera la decisión sobre sobrantes sin mostrar un error ni confirmar un descarte", () => {
  expect(finishPreparation(run, { creamchoice: "some", creamkeep: "" })).toEqual({ pending: true });
  expect(finishPreparation(run, {})).toEqual({ pending: true });
  expect(finishPreparation(run, { creammade: "9" }).body).toMatchObject({
    packaging: 125,
    extraCost: 80,
    yields: [{ produced: 9, keep: 0, active: 30, extras: 47 }],
  });
});

it("guarda solo el sobrante elegido y elimina fechas sin porciones", () => {
  const fields = { creamexpiry: "2026-12-31", creamkeep: "2", pack: "1,75" };
  for (const [choice, keep] of [
    ["all", 3],
    ["some", 2],
    ["none", 0],
  ] as const) {
    const body = finishPreparation(run, { ...fields, creamchoice: choice }).body;
    expect(body?.packaging).toBe(175);
    expect(body?.yields[0]).toMatchObject({ keep, expiry: keep ? fields.creamexpiry : undefined });
  }
  expect(finishPreparation(run, { ...fields, creamchoice: "some", creamkeep: "4" }).error).toContain("Crema");
  expect(finishPreparation(run, { creammade: "8" }).error).toContain("Crema");
});

it("no cuenta dos veces porciones reutilizadas ni altera los pasos sin producción", () => {
  const step = run.steps[0];
  const mixed = {
    ...run,
    steps: [
      { ...step, fresh: 6 },
      { ...step, recipe: "base", batches: 0, produced: 0, fresh: 0, active: 0, extras: 0 },
    ],
  };
  expect(finishPreparation(mixed, { creamchoice: "all" }).body?.yields.map((y) => y.keep)).toEqual([6, 0]);
});
