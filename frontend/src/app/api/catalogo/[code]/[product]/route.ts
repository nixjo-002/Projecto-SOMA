import { backendFetch } from "@/lib/backendFetch";
import { localCatalog, catalogId } from "@/lib/localCatalog";

export async function GET(request: Request, { params }: { params: Promise<{ code: string; product: string }> }) {
  const { code, product } = await params;
  if (!localCatalog(code) || !catalogId.test(product)) return new Response(null, { status: 404 });
  const variant = new URL(request.url).searchParams.get("size");
  const size = variant === "card" || variant === "thumb" ? "?size=" + variant : "";
  const response = await backendFetch("/catalog/" + code + "/photo/" + product + size, { cache: "no-store" }, "");
  if (!response.ok) return new Response(null, { status: response.status });
  return new Response(response.body, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
