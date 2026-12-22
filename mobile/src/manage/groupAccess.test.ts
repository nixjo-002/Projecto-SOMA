import { expect, it, vi } from "vitest";
import { api, type Session } from "../api";
import { isCashKey, notifyGroupDenial, watchGroupDenials } from "./groupAccess";

const session = { role: "user", sessionId: "a", user: { id: "socio" } } as Session;

it("un rechazo de otra sesión, cuenta o grupo no cierra la ficha actual", () => {
  const deny = vi.fn();
  const stop = watchGroupDenials(session, "sol", deny);
  const path = "manage/groups/sol/members/id";
  notifyGroupDenial({ ...session, sessionId: "b" }, path);
  notifyGroupDenial({ ...session, user: { id: "otro", name: "Otro" } }, path);
  notifyGroupDenial({ ...session, role: "admin" }, path);
  notifyGroupDenial(session, "manage/groups/sol-dos/cash");
  notifyGroupDenial(session, "member/groups/sol");
  expect(deny).not.toHaveBeenCalled();
  notifyGroupDenial(session, "manage/results/sol");
  stop();
  notifyGroupDenial(session, path);
  expect(deny).toHaveBeenCalledTimes(1);
});

it("informa de un 403 aunque la respuesta de la ficha no sea JSON", async () => {
  const deny = vi.fn();
  const stop = watchGroupDenials(session, "sol", deny);
  try {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 403 })));
    await expect(api("manage/groups/sol/members/id/history", session)).rejects.toMatchObject({ status: 403 });
    expect(deny).toHaveBeenCalledOnce();
  } finally {
    stop();
    vi.unstubAllGlobals();
  }
});

it("distingue fichas de grupos con prefijos compartidos y de intentos de pago", () => {
  expect(isCashKey("cash-sol", "sol")).toBe(true);
  expect(isCashKey("cash-sol-aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa", "sol")).toBe(true);
  expect(isCashKey("cash-sol-dos", "sol")).toBe(false);
  expect(isCashKey("payment-sol", "sol")).toBe(false);
});
