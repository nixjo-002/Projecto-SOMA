import { it, expect } from "vitest";
import { messageParts, recipientInfo } from "./messagePreview";

it("interpreta negritas sin perder saltos ni asteriscos sueltos", () => {
  const parts = messageParts("*Aviso*\n*Total:* $20\n*");
  expect(parts.filter((p) => p.bold).map((p) => p.text)).toEqual(["Aviso", "Total:"]);
  expect(parts.map((p) => p.text).join("")).toBe("Aviso\nTotal: $20\n*");
});

it("distingue destinatario, personas incluidas y estado sin duplicar al titular", () => {
  expect(recipientInfo({ name: "Ana", people: ["Ana"], sent: true })).toBe("Enviado");
  expect(recipientInfo({ name: "Ana", people: ["Ana", "Eva"], sent: false })).toBe("Pendiente · También para Eva");
  expect(recipientInfo({ name: "Ana", people: ["Eva"] })).toBe("Para Eva");
});
