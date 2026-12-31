import { expect, it, vi } from "vitest";
import type { Session } from "../api";
import { createVisitCache } from "./visitCache";

const session = { sessionId: "a", user: { id: "owner" } } as Session;

it("no mezcla cuentas adicionales ni conserva respuestas al perder acceso", async () => {
  const visits = createVisitCache(1);
  const get = vi.fn(async () => "uno");
  await visits.read("group?cuenta=1", session, true, get);
  await visits.read("group?cuenta=1", session, true, get);
  expect(get).toHaveBeenCalledOnce();
  expect(visits.peek("group?cuenta=2", session)).toBeUndefined();
  expect(visits.peek("group?cuenta=1", { ...session, offline: true })).toBeUndefined();
  await visits.read("group?cuenta=2", session, true, async () => "dos");
  expect(visits.peek("group?cuenta=1", session)).toBeUndefined();
  await expect(visits.read("group?cuenta=2", session, false, async () => {
    throw new Error("Acceso revocado");
  })).rejects.toThrow("revocado");
  expect(visits.peek("group?cuenta=2", session)).toBeUndefined();
});

it("una respuesta tardía nunca reemplaza a una cuenta nueva", async () => {
  const visits = createVisitCache();
  let resolve!: (data: number) => void;
  const old = visits.read("list", session, true, () => new Promise<number>(done => { resolve = done; }));
  const next = { ...session, sessionId: "b" };
  await visits.read("list", next, true, async () => 20);
  resolve(1);
  await expect(old).rejects.toThrow("vigente");
  expect(visits.peek("list", next)).toBe(20);
});
