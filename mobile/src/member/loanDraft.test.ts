import { expect, it } from "vitest";
import { editLoan, validateLoanAmount, sameLoanQuote } from "./loanDraft";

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
