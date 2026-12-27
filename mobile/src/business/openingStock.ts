import { rawAmount } from "./inventory";
import { numberField, type Offer } from "./model";

export function openingStock(
  offer: Pick<Offer, "unit" | "size" | "cents">,
  quantity: string,
  unit: string,
  value: string,
) {
  const scaled = (offer.unit === "g" && unit === "kg") || (offer.unit === "ml" && unit === "L");
  if (!scaled && unit !== offer.unit) throw Error("Revisa la unidad del ingrediente.");
  const amount = rawAmount(quantity, offer.unit, "Cantidad disponible") * (scaled ? 1000 : 1);
  if (amount > 1e14) throw Error("La cantidad supera el máximo permitido.");
  // Inventory stores hundredths of the base unit. Round once for the whole lot.
  const estimated = Math.round((amount * offer.cents) / (offer.size * 100));
  const cents = value.trim() ? numberField(value, "Valor de lo que queda", true, 1, 1e10) : estimated;
  if (cents < 1 || cents > 1e10)
    throw Error("Revisa el valor de lo que queda. Debe ser al menos un centavo.");
  return { amount, cents };
}
