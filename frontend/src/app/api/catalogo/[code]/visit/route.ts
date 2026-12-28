import { backendFetch } from "@/lib/backendFetch";
import { localCatalog } from "@/lib/localCatalog";
import { readJsonLimited, bodyErrorResponse } from "@/lib/requestBody";

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!localCatalog(code)) return new Response(null, { status: 404 });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return new Response(null, { status: 415 });
  try {
    const body = await readJsonLimited(request, 4096);
    if (!body || typeof body !== "object") return new Response(null, { status: 400 });
    const { visit, version, seen, added } = body as Record<string, unknown>;
    const response = await backendFetch(
      "/catalog/" + code + "/visit",
      { method: "POST", body: JSON.stringify({ visit, version, seen, added }) },
      "",
    );
    return new Response(null, { status: response.ok ? 204 : response.status });
  } catch (e) {
    return bodyErrorResponse(e) ?? new Response(null, { status: 503 });
  }
}
