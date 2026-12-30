import { expect, it } from "vitest";
import { storageOwner } from "./storageOwner";

it("aísla los borradores del administrador por titular y de la cuenta del socio", () => {
  const session = { user: { id: "client", name: "" }, token: "", role: "user" as const, expiresAt: 0, sessionId: "" };
  const first = storageOwner({ ...session, role: "admin", managedBusinessOwner: "client" });
  const second = storageOwner({ ...session, role: "admin", managedBusinessOwner: "other" });
  expect(first).not.toBe(second);
  expect(first).not.toBe(storageOwner(session));
  expect(storageOwner(session)).toBe("client");
});
