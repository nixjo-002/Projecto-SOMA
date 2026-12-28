import { readAmount, requiredText } from "./editorFields";

export function quoteDetails(fields: Record<string, string>) {
  const extra = fields.addon?.trim() || fields.cost || fields.charge
    ? {
        name: requiredText("addon", fields.addon),
        cost: readAmount("cost", fields.cost || "0", true, 0),
        charge: readAmount("charge", fields.charge || "0", true, 0),
      }
    : undefined;
  return {
    extra,
    customer: fields.customer || undefined,
    client: fields.customer ? undefined : fields.client?.trim() || undefined,
    day: fields.day || undefined,
    notes: fields.notes?.trim() || undefined,
  };
}
