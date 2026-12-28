import type { Customer } from "./orders";
import { normalize } from "./navigation";

export function initialContact(customers: Customer[], savedId?: string, name?: string) {
  if (savedId && customers.some((c) => c.id === savedId)) return savedId;
  return !customers.length || name?.trim() ? "new" : "";
}

export function contactDraft(name: string, phone: string) {
  const digits = phone.replace(/[\s()-]/g, "");
  const error = !name.trim()
    ? "Escribe el nombre del cliente."
    : name.trim().length > 90
      ? "Usa hasta 90 caracteres para el nombre."
      : !/^(?:[+]?[0-9]{7,15})?$/.test(digits)
        ? "Revisa el teléfono (7 a 15 dígitos)."
        : "";
  return { contact: { name: name.trim(), phone: digits }, error };
}

export function similarContacts(customers: Customer[], draft: Pick<Customer, "name" | "phone">) {
  const name = normalize(draft.name);
  return customers.filter((c) =>
    (!!name && normalize(c.name) === name) ||
    (!!draft.phone && c.phone === draft.phone),
  );
}
