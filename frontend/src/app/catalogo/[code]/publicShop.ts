import { cache } from "react";
import { backendFetch } from "@/lib/backendFetch";
import { localCatalog } from "@/lib/localCatalog";
import type { Shop } from "./Store";

export const publicShop = cache(async (address: string): Promise<{ code: string; shop: Shop } | null> => {
  const direct = localCatalog(address);
  if (
    !direct &&
    (process.env.SOMA_LOCAL_CATALOG !== "1" ||
      !/^(?!vista$|borrador$)(?=.{3,32}$)[a-z0-9]+(?:-[a-z0-9]+)*$/.test(address))
  )
    return null;
  const response = await backendFetch(
    "/catalog/" + address + (direct ? "" : "/by-address"),
    { cache: "no-store" },
    "",
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("No se pudo abrir el catálogo.");
  const data = await response.json();
  return direct ? { code: address, shop: data } : data;
});

export function catalogOrigin(host: string | null) {
  const fallback = "http://localhost:3000";
  if (
    !host ||
    !/^(?:localhost|127\.0\.0\.1|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})(?::\d{1,5})?$/.test(
      host,
    )
  )
    return fallback;
  return URL.parse("http://" + host)?.origin ?? fallback;
}

export function tagline(shop: Shop) {
  return shop.profile?.tagline?.trim() || shop.intro.trim() || "Explora el catálogo y haz tu pedido";
}
