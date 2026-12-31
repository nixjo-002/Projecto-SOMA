import { expect, it, vi } from "vitest";
import { restoreEntry } from "./entry";
import type { Session } from "../api";
import type { LinkedAccount } from "./model";

const session = { user: { id: "a" } } as Session;
const linked = [{ subject: "a" }] as LinkedAccount[];
const support = async () => ({ available: true, label: "huella", icon: "finger-print" as const });

it("lee las cuentas una vez y bloquea la sesión vinculada antes del ingreso", async () => {
  const accounts = vi.fn(async () => linked);
  const clear = vi.fn(async () => {});
  const result = await restoreEntry(async () => session, accounts, support, clear);
  expect(result.session).toBeNull();
  expect(result.entry?.accounts).toBe(linked);
  expect(result.lockedSubject).toBe("a");
  expect(accounts).toHaveBeenCalledTimes(1);
  expect(clear).toHaveBeenCalledTimes(1);
});

it("conserva la sesión sin vínculo y muestra el selector si no hay sesión", async () => {
  const clear = vi.fn(async () => {});
  expect((await restoreEntry(async () => session, async () => [], support, clear)).session).toBe(session);
  const result = await restoreEntry(async () => null, async () => linked, support, clear);
  expect(result.entry?.accounts).toBe(linked);
  expect(result.lockedSubject).toBeNull();
  expect(clear).not.toHaveBeenCalled();
});

it("no restaura acceso si falla la lectura de vínculos o el cierre", async () => {
  const fail = async () => { throw new Error("almacenamiento"); };
  await expect(restoreEntry(async () => session, fail, support, fail)).rejects.toThrow("almacenamiento");
  await expect(restoreEntry(async () => session, async () => linked, support, fail)).rejects.toThrow("almacenamiento");
});
