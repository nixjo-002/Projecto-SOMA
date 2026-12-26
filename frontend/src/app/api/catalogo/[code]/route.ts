import { backendFetch } from "@/lib/backendFetch";
import { readJsonLimited, bodyErrorResponse } from "@/lib/requestBody";
import { localCatalog } from "@/lib/localCatalog";

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!localCatalog(code)) return new Response(null, { status: 404 });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return new Response(null, { status: 415 });
  try {
    const body = await readJsonLimited(request, 8192);
    const response = await backendFetch(
      "/catalog/" + code,
      { method: "POST", body: JSON.stringify(body) },
      "",
    );
    return Response.json({ received: response.ok }, { status: response.status });
  } catch (e) {
    return bodyErrorResponse(e) ?? new Response(null, { status: 503 });
  }
}
