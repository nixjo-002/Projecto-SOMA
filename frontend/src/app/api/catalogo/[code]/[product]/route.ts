import { backendFetch } from "@/lib/backendFetch";
import { localCatalog, catalogId } from "@/lib/localCatalog";

export async function GET(_: Request, { params }: { params: Promise<{ code: string; product: string }> }) {
  const { code, product } = await params;
  if (!localCatalog(code) || !catalogId.test(product)) return new Response(null, { status: 404 });
  const response = await backendFetch("/catalog/" + code + "/photo/" + product, { cache: "no-store" }, "");
  if (!response.ok) return new Response(null, { status: response.status });
  return new Response(response.body, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
