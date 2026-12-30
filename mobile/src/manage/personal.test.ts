import { it, expect } from "vitest";
import { accountId, openingAmount, effectiveRate, personalPanel } from "./personal";
import { managementLocation, managementBackPath } from "../management";
it("separa la cuenta administrativa de la cuenta propia", () => {
  const id = "aaaa0000-1234-4123-9123-000000000000";
  const path = personalPanel + "/" + id;
  const url = "https://example.test";
  expect(accountId(path)).toBe(id);
  expect(accountId(path + "?userId=me")).toBe(id);
  expect(accountId(personalPanel + "/me")).toBeUndefined();
  expect(accountId(path + "/other")).toBeUndefined();
  expect(managementBackPath(managementLocation(url + path, url), null)).toBe(personalPanel);
});
it("distingue cero y saldos negativos de un campo incompleto", () => {
  expect(openingAmount("0")).toBe(0);
  expect(openingAmount("-3,25")).toBe(-3.25);
  for (const amount of ["", "-", "32,456", "1.2.3", "1e2"]) expect(openingAmount(amount)).toBeNull();
});
it("envía la tasa efectiva como fracción con hasta seis decimales", () => {
  expect(effectiveRate("4,75")).toBe(0.0475);
  expect(effectiveRate("0.01")).toBe(0.0001);
  expect(effectiveRate("4.6347")).toBe(0.046347);
  expect(effectiveRate("50")).toBe(0.5);
  for (const text of ["0", "50.01", "1.23456", ""]) expect(effectiveRate(text)).toBeNull();
});
