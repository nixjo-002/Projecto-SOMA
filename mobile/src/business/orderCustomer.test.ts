import { expect, it } from "vitest";
import { contactDraft, initialContact, similarContacts } from "./orderCustomer";

const clients = [
  { id: "one", name: "Sol", phone: "0990000001" },
  { id: "two", name: "Sol", phone: "0990000002" },
];

it("mantiene la selección por identificador, sin asignar por nombre", () => {
  expect(initialContact(clients, "two", "Sol")).toBe("two");
  expect(initialContact(clients, undefined, "Sol")).toBe("new");
  expect(initialContact(clients, "missing", "Sol")).toBe("new");
  expect(initialContact(clients)).toBe("");
  expect(initialContact([])).toBe("new");
});
it("permite omitir el teléfono y valida el que se escribe", () => {
  expect(contactDraft(" Sol ", "")).toEqual({ contact: { name: "Sol", phone: "" }, error: "" });
  expect(contactDraft("Sol", "+593 (99) 000-0001").contact.phone).toBe("+593990000001");
  expect(contactDraft(" ", "").error).toBeTruthy();
  expect(contactDraft("Sol", "123").error).toBeTruthy();
});
it("sugiere homónimos y teléfonos coincidentes sin elegir por el usuario", () => {
  expect(similarContacts(clients, { name: "sol", phone: "" })).toEqual(clients);
  expect(similarContacts(clients, { name: "Alba", phone: "0990000002" })).toEqual([clients[1]]);
  expect(similarContacts(clients, { name: "", phone: "" })).toEqual([]);
});
