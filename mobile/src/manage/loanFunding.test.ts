import { expect, it } from "vitest";
import { loanFunding } from "./loanFunding";

const share = { name: "Vera - Ana", bucket: "fee", bucketLabel: "Cuota", funded: 3.33, percent: 33.33, capitalReturned: 1.11, earned: 0.01 };

it("agrupa por origen y conserva los centavos que ya repartió el libro", () => {
  const result = loanFunding(10, [
    share, { ...share, name: "Ríos - José", earned: 0 },
    { ...share, name: "Fondo SOMA", bucket: "soma", bucketLabel: "Fondo SOMA", funded: 3.34, capitalReturned: 1.12 },
  ]);
  expect(result).toMatchObject({
    status: "ready", funded: 1000, returned: 334, remaining: 666, interest: 2,
    sources: [{ funded: 666, returned: 222, interest: 1 }, { funded: 334, returned: 112, interest: 1 }],
  });
});

it("no confunde intereses cobrados con capital recuperado", () => {
  expect(loanFunding(3.33, [{ ...share, capitalReturned: 0, earned: 1 }])).toMatchObject({ remaining: 333, interest: 100 });
  expect(loanFunding(3.33, [{ ...share, capitalReturned: 3.33 }])).toMatchObject({ remaining: 0 });
});

it("distingue préstamos antiguos de registros inconsistentes", () => {
  expect(loanFunding(10, [])).toEqual({ status: "missing" });
  expect(loanFunding(3.34, [share])).toEqual({ status: "mismatch" });
  for (const value of [{ earned: -1 }, { capitalReturned: 4 }, { funded: 3.331 }, { earned: NaN }]) {
    expect(loanFunding(3.33, [{ ...share, ...value }])).toEqual({ status: "mismatch" });
  }
});

it("oculta el reparto si cambió la recuperación o la ganancia de la actividad", () => {
  const totals = { recovered: 3.33, gain: 0.01 };
  const rows = [{ ...share, capitalReturned: 3.33 }];
  expect(loanFunding(3.33, rows, totals).status).toBe("ready");
  expect(loanFunding(3.33, rows, { ...totals, gain: 0 }).status).toBe("mismatch");
  expect(loanFunding(3.33, rows, { ...totals, recovered: 3 }).status).toBe("mismatch");
});
