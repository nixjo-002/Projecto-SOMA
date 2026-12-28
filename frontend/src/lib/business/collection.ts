// Copia de mobile/src/business/collection.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { money, numberField, type Workshop } from "./model";

export type CollectionNotice = {
  target: { quote: string } | { cart: string };
  cents: number;
  method: "transfer" | "cash";
  sequence: number;
  repeated?: boolean;
};

export function collectionInput(amount: string, balance: number) {
  if (!amount.trim()) return {};
  try {
    const cents = numberField(amount, "Importe", true, 1, 100000000000);
    if (cents > balance) return { error: "El máximo es " + money(balance) + "." };
    return { cents, remaining: balance - cents };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

// El acceso se habilita solo cuando el servidor ya devolvió el movimiento guardado.
export function collectionDetail(data: Pick<Workshop, "orders" | "salePayments">, notice: CollectionNotice) {
  const { target, sequence, cents, method } = notice;
  if ("cart" in target) {
    const entry = data.salePayments?.find((e) => e.cart === target.cart && e.sequence === sequence);
    if (entry?.cents === cents && entry.method === method && data.orders.some((o) => o.cart === target.cart))
      return { kind: "sale" as const, cart: target.cart };
  } else {
    const order = data.orders.find((o) => o.quote === target.quote);
    const entry = order?.entries.find((e) => e.sequence === sequence);
    if (order && entry?.cents === cents && entry.method === method) return { kind: "detail" as const, order };
  }
}
