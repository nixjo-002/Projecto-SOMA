import { expect, it, vi } from "vitest";
import type { Session } from "../api";
import { createVisitCache, navigationWindow } from "../offline/visitCache";
import { invalidateRecentReads } from "../offline/freshness";
import type { Receipt } from "./receiptStatus";
import { reuseReceipts, reuseRequests } from "./groupVisits";

const session = { sessionId: "local" } as Session;
const applied: Receipt = { id: "a", received_at: "2026-12-31", status: "applied", personal: 20 };

it("consulta de nuevo los comprobantes que aún pueden recibir un abono", () => {
  expect(reuseReceipts()).toBe(false);
  expect(reuseReceipts([])).toBe(true);
  expect(reuseReceipts([applied])).toBe(true);
  expect(reuseReceipts([applied, { ...applied, status: "review" }])).toBe(false);
  expect(reuseReceipts([{ ...applied, status: "processing" }])).toBe(false);
  expect(reuseReceipts([{ ...applied, unassigned: 1 }])).toBe(false);
});

it("no congela una solicitud pendiente al cambiar de pestaña", async () => {
  const cache = createVisitCache(6);
  const read = vi.fn(async () => ({ requests: [{ pending: false }] }))
    .mockResolvedValueOnce({ requests: [{ pending: true }] });
  const visit = () => cache.read("loans", session, reuseRequests(cache.peek("loans", session)), read);
  expect((await visit()).requests[0].pending).toBe(true);
  expect((await visit()).requests[0].pending).toBe(false);
  await visit();
  expect(read).toHaveBeenCalledTimes(2);
});

it("comparte lecturas simultáneas y vuelve a consultar al deslizar, escribir o vencer el plazo", async () => {
  vi.useFakeTimers();
  try {
    const cache = createVisitCache(6);
    const read = vi.fn(async () => [applied]);
    const visit = (manual = false) => cache.read("payments", session,
      !manual && reuseReceipts(cache.peek("payments", session)), read);
    await Promise.all([visit(), visit()]);
    await visit();
    expect(read).toHaveBeenCalledOnce();
    await visit(true);
    invalidateRecentReads();
    await visit();
    vi.advanceTimersByTime(navigationWindow);
    await visit();
    expect(read).toHaveBeenCalledTimes(4);
  } finally {
    vi.useRealTimers();
  }
});
