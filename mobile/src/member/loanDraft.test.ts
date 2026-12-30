import { expect, it } from "vitest";
import { editLoan, validateLoanAmount, sameLoanQuote, loanQuoteKey, loanRequestBody } from "./loanDraft";

it("acepta centavos hasta el máximo y distingue la edición de un monto inválido", () => {
  expect(validateLoanAmount("", 500)).toBe("empty");
  expect(validateLoanAmount("300,", 500)).toBe("incomplete");
  expect(validateLoanAmount("300.", 500)).toBe("incomplete");
  expect(validateLoanAmount("300,25", 500)).toBe("valid");
  expect(validateLoanAmount("500.00", 500)).toBe("valid");
  expect(validateLoanAmount("500,01", 500)).toBe("above");
  expect(validateLoanAmount("500.01", 0)).toBe("valid");
  for (const amount of ["0", "-100", "30.505", "abc"])
    expect(validateLoanAmount(amount, 500)).toBe("invalid");
});

it("solo conserva la propuesta si se mantienen su monto y plazo", () => {
  const proposal = { expiresAt: "2027-06-01", interest: 30, monthly: 165 };
  const original = { amount: "300", term: 2, reason: "", proposal };
  const edited = editLoan(original, { reason: "Estudios" });
  expect(edited.proposal).toEqual(proposal);
  expect(editLoan(edited, { term: 2 }).proposal).toEqual(proposal);
  expect(editLoan(edited, { amount: "400" }).proposal).toBeUndefined();
  expect(editLoan(edited, { term: 3 }).proposal).toBeUndefined();
  expect(original.reason).toBe("");
});

it("requiere otra revisión si cambia el mes, el costo o el reparto de centavos", () => {
  const quote = { total: 102, totalInterest: 2, rows: [{ period: "2026-05", total: 51 }, { period: "2026-06", total: 51 }] };
  expect(sameLoanQuote(quote, structuredClone(quote))).toBe(true);
  expect(sameLoanQuote(quote, { ...quote, totalInterest: 3 })).toBe(false);
  expect(sameLoanQuote(quote, { ...quote, rows: quote.rows.slice(1) })).toBe(false);
  expect(sameLoanQuote(quote, { ...quote, rows: [{ period: "2026-04", total: 51 }, quote.rows[1]] })).toBe(false);
  expect(sameLoanQuote(quote, { ...quote, rows: quote.rows.map((r, i) => ({ ...r, total: i ? 51.01 : 50.99 })) })).toBe(false);
});

it("respeta el mínimo del grupo y no envía el motivo a la simulación", () => {
  expect(validateLoanAmount("0,99", 0)).toBe("below");
  expect(validateLoanAmount("4", 100, 5)).toBe("below");
  expect(validateLoanAmount("5", 100, 5)).toBe("valid");
  const draft = { amount: "5,01", term: 2, reason: "Compras" };
  expect(loanRequestBody(draft)).toEqual({ amount: 5.01, termMonths: 2 });
  expect(loanQuoteKey(draft)).toBe(loanQuoteKey({ ...draft, reason: "Otro" }));
  expect(loanQuoteKey(draft)).not.toBe(loanQuoteKey({ ...draft, term: 3 }));
});

it("pide revisar si cambia el día o la tasa aun con el mismo total", () => {
  const row = { period: "2027-01", total: 105, dueDay: "2027-01-15" };
  const quote = { rate: 5, total: 105, totalInterest: 5, rows: [row] };
  expect(sameLoanQuote(quote, { ...quote, rate: 5.001 })).toBe(false);
  expect(sameLoanQuote(quote, { ...quote, rows: [{ ...row, dueDay: "2027-01-16" }] })).toBe(false);
});
