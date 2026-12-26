import { backendFetch } from "@/lib/backendFetch";
import { readJsonLimited, bodyErrorResponse } from "@/lib/requestBody";
import { localCatalog, catalogId } from "@/lib/localCatalog";

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!localCatalog(code)) return new Response(null, { status: 404 });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return new Response(null, { status: 415 });
  try {
    const body = await readJsonLimited(request, 8192);
    const cart = body && typeof body === "object" && "items" in body;
    const response = await backendFetch(
      "/catalog/" + code + (cart ? "/cart" : ""),
      { method: "POST", body: JSON.stringify(body) },
      "",
    );
    if (cart && response.ok) {
      const { tracking } = await response.json();
      if (typeof tracking !== "string" || !catalogId.test(tracking))
        return new Response(null, { status: 502 });
      return Response.json({ received: true, tracking }, { headers: { "Cache-Control": "no-store" } });
    }
    return Response.json({ received: response.ok }, { status: response.status });
  } catch (e) {
    return bodyErrorResponse(e) ?? new Response(null, { status: 503 });
  }
}
