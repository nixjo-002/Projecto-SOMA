import { notFound } from "next/navigation";
import { backendFetch } from "@/lib/backendFetch";
import { localCatalog, previewTheme } from "@/lib/localCatalog";
import Store from "./Store";

export const metadata = {
  title: "Catálogo · SOMA",
  description: "Productos por encargo",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ vista?: string | string[] }>;
}) {
  const { code } = await params;
  if (!localCatalog(code)) notFound();
  const response = await backendFetch("/catalog/" + code, { cache: "no-store" }, "");
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("No se pudo abrir el catálogo.");
  const shop = await response.json();
  const theme = previewTheme((await searchParams).vista);
  return <Store code={code} preview={!!theme} shop={theme ? { ...shop, theme } : shop} />;
}
