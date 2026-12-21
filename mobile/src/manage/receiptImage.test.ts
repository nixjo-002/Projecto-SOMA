import { expect, it } from "vitest";
import { receiptImage } from "./receiptImage";

it("entrega la autorización a Image de Android en una lista y mantiene el token fuera del enlace", () => {
  const session = { token: "prueba-privada", sessionId: "s", role: "user" as const, expiresAt: 0, user: { id: "1", name: "Demo" } };
  const source = receiptImage(session, "manage/groups/g/members/m/history/v");
  expect(source).toHaveLength(1);
  expect(source[0].uri).toBe("https://bancasoma.online/api/mobile/manage/groups/g/members/m/history/v");
  expect(source[0].headers.Authorization).toBe("Bearer " + session.token);
  expect(source[0].cache).toBe("reload");
});
