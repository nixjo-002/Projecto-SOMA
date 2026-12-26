import { expect, it } from "vitest";
import { receiptSize } from "./receiptSize";

it("amplía comprobantes horizontales sin deformarlos", () => {
  expect(receiptSize(300, 2, false)).toEqual({ width: 300, height: 150 });
  expect(receiptSize(300, 2, true)).toEqual({ width: 600, height: 300 });
});

it("ajusta recibos largos a la hoja y conserva sus proporciones", () => {
  expect(receiptSize(320, 0.25, false)).toEqual({ width: 65, height: 260 });
  expect(receiptSize(320, 0.25, true)).toEqual({ width: 320, height: 1280 });
  expect(receiptSize(320, NaN, false)).toEqual({ width: 260, height: 260 });
});
