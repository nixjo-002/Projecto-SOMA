// Copia de mobile/src/business/storeReview.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { checkAccent, validAddress, webSettings, StoreIssue } from "./catalog";

export function reviewStore(
  slug: string,
  savedSlug: string | null | undefined,
  accent: string,
  ...args: Parameters<typeof webSettings>
) {
  const [, ids, products] = args;
  if (!ids.length || ids.length > 30)
    return { step: "products", message: "Elige entre 1 y 30 productos para tu página." } as const;
  if ((slug || savedSlug) && !validAddress(slug))
    return { step: "brand", message: "Corrige la dirección de tu tienda." } as const;
  try {
    checkAccent(accent);
  } catch (error) {
    return { step: "design", message: (error as Error).message } as const;
  }
  try {
    const { listings } = webSettings(...args);
    const items = listings.map((line) => {
      const item = products.find((p) => p.id === line.product);
      if (!item) throw new Error("Revisa los productos que ya no están disponibles.");
      return {
        id: item.id,
        name: item.name,
        price: line.price ?? item.price,
        photo: !line.hiddenPhoto && !!(line.image || item.pictured),
      };
    });
    return { items };
  } catch (error) {
    return {
      step: error instanceof StoreIssue ? error.step : "products",
      message: (error as Error).message,
    } as const;
  }
}
