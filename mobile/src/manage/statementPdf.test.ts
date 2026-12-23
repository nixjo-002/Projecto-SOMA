import { expect, it } from "vitest";
import { statementPdf } from "./statementPdf";

it("solo acepta datos PDF en base64 con un límite de 6 MiB decodificados", () => {
  const valid = btoa("%PDF-1.4");
  expect(statementPdf(valid)).toBe(valid);
  expect(statementPdf(btoa("%PDF-2.0"))).toBeTruthy();
  for (const invalid of [null, {}, "", "file:///x.pdf", btoa("<html>"), valid + "?", valid + "====", valid.repeat(700000)])
    expect(statementPdf(invalid)).toBeNull();
});
