import { posts } from "./publicaciones/posts";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { previewTheme } from "@/lib/localCatalog";
import { catalogOrigin, publicShop, tagline } from "./publicShop";
import Store from "./Store";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ post?: string; vista?: string | string[] }>;
};
export async function generateMetadata({ params, searchParams }: Props) {
  const { code } = await params;
  const data = await publicShop(code);
  const robots = { index: false, follow: false };
  if (!data) return { robots, title: "Catálogo no disponible" };
  const { shop } = data;
  const key = (await searchParams).post;
  const post = key ? posts(shop).find((p) => p.key === key) : undefined;
  const base = catalogOrigin((await headers()).get("host")) + "/catalogo/" + code;
  const url = post ? base + "?post=" + post.key : base;
  const title = post ? post.title + " · " + shop.name : shop.name;
  const description = post ? post.lead + " · " + post.detail : tagline(shop);
  const image = base + "/tarjeta?v=" + shop.version + (post ? "&post=" + post.key : "");
  return {
    title: { absolute: title },
    description,
    robots,
    openGraph: {
      title,
      description,
      url,
      images: [{ url: image, width: 1200, height: 630, alt: "Catálogo de " + title }],
    },
    twitter: { card: "summary_large_image" as const, title, description, images: [image] },
  };
}
export default async function Page({ params, searchParams }: Props) {
  const result = await publicShop((await params).code);
  if (!result) notFound();
  const { code, shop } = result;
  const theme = previewTheme((await searchParams).vista);
  return <Store code={code} preview={!!theme} shop={theme ? { ...shop, theme } : shop} />;
}
