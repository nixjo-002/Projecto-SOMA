import { parseAmount } from "./finance/input";

export type LoanDraft = {
  amount: string;
  term: number;
  reason: string;
  proposal?: { expiresAt: string; interest: number; monthly: number };
};

export function editLoan(draft: LoanDraft, patch: Partial<Omit<LoanDraft, "proposal">>): LoanDraft {
  const next = { ...draft, ...patch };
  if (draft.amount !== next.amount || draft.term !== next.term) next.proposal = undefined;
  return next;
}

export function validateLoanAmount(text: string, max: number, min = 1) {
  const value = parseAmount(text);
  if (!value && /^\d{1,8}[.,]$/.test(text.trim())) return "incomplete";
  if (!value) return text.trim() ? "invalid" : "empty";
  if (value < min) return "below";
  return max > 0 && value > max ? "above" : "valid";
}

export type LoanQuote = { rate?: number; total: number; totalInterest: number; rows: { period: string; dueDay?: string; total: number }[] };

export function sameLoanQuote(previous: LoanQuote, current: LoanQuote) {
  return previous.rate === current.rate && previous.total === current.total && previous.totalInterest === current.totalInterest &&
    previous.rows.length === current.rows.length && previous.rows.every((row, index) =>
      row.period === current.rows[index].period && row.dueDay === current.rows[index].dueDay && row.total === current.rows[index].total);
}

export function loanQuoteKey(draft: LoanDraft) {
  return JSON.stringify([draft.amount, draft.term, draft.proposal]);
}

export function loanRequestBody(draft: LoanDraft) {
  return { amount: parseAmount(draft.amount), termMonths: draft.term, proposal: draft.proposal };
}
