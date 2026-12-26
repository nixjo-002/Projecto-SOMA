import { POST as visit } from "../app/api/catalogo/[code]/visit/route";
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "../app/api/catalogo/[code]/route";
import { GET } from "../app/api/catalogo/[code]/[product]/route";
import { backendFetch } from "./backendFetch";
vi.mock("./backendFetch", () => ({ backendFetch: vi.fn() }));
const code = "521b2d18-9ac4-41bc-a667-04dcced38591";
const product = "a5b16ee7-5f4a-4726-af7a-702863fec19f";
const post = (body: string) =>
  new Request("http://localhost/api/catalogo/" + code, {
    method: "POST",
    body,
    headers: { "Content-Type": "application/json" },
  });
const params = Promise.resolve({ code, product });
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it("mantiene cerrados los accesos sin activación local y rechaza identificadores inválidos", async () => {
  vi.stubEnv("SOMA_LOCAL_CATALOG", "0");
  expect((await POST(post("{}"), { params })).status).toBe(404);
  vi.stubEnv("SOMA_LOCAL_CATALOG", "1");
  expect(
    (await GET(new Request("http://localhost"), { params: Promise.resolve({ code, product: "../private" }) }))
      .status,
  ).toBe(404);
  expect((await POST(post(JSON.stringify("x".repeat(9000))), { params })).status).toBe(413);
  expect(backendFetch).not.toHaveBeenCalled();
});
it("envía la solicitud sin credenciales del navegador y devuelve solo el acuse", async () => {
  vi.stubEnv("SOMA_LOCAL_CATALOG", "1");
  vi.mocked(backendFetch).mockResolvedValueOnce(Response.json({ private: "secret" }));
  const response = await POST(post("{}"), { params });
  expect(await response.json()).toEqual({ received: true });
  expect(backendFetch).toHaveBeenCalledWith("/catalog/" + code, { method: "POST", body: "{}" }, "");
});
it("evita almacenar las fotografías del catálogo", async () => {
  vi.stubEnv("SOMA_LOCAL_CATALOG", "1");
  vi.mocked(backendFetch).mockResolvedValueOnce(new Response("image"));
  const img = await GET(new Request("http://localhost"), { params });
  expect(img.headers.get("cache-control")).toContain("no-store");
  expect(await img.text()).toBe("image");
  expect(backendFetch).toHaveBeenCalledWith("/catalog/" + code + "/photo/" + product, expect.anything(), "");
});
it("solo devuelve el enlace privado del carrito y evita guardar el acuse", async () => {
  vi.stubEnv("SOMA_LOCAL_CATALOG", "1");
  const body = JSON.stringify({ items: [{ product, quantity: 2 }] });
  vi.mocked(backendFetch).mockResolvedValueOnce(Response.json({ tracking: product, phone: "privado" }));
  const response = await POST(post(body), { params });
  expect(backendFetch).toHaveBeenCalledWith("/catalog/" + code + "/cart", { method: "POST", body }, "");
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.json()).toEqual({ received: true, tracking: product });
  vi.mocked(backendFetch).mockResolvedValueOnce(Response.json({ tracking: "../other" }));
  expect((await POST(post(body), { params })).status).toBe(502);
});

it("solo admite una plantilla conocida para la vista previa", async () => {
  const { previewTheme, catalogThemes } = await import("./localCatalog");
  for (const theme of catalogThemes) expect(previewTheme(theme)).toBe(theme);
  for (const input of [undefined, ["miel", "bosque"], "__proto__", "constructor", "otra"])
    expect(previewTheme(input)).toBeUndefined();
});

it("valida el cupón sin enviar datos de contacto ni devolver secretos", async () => {
  vi.stubEnv("SOMA_LOCAL_CATALOG", "1");
  vi.mocked(backendFetch).mockResolvedValueOnce(Response.json({ valid: true, margin: 35 }));
  const response = await POST(post(JSON.stringify({ checkCoupon: "CASA20", version: 2, phone: "privado" })), {
    params,
  });
  expect(backendFetch).toHaveBeenCalledWith(
    "/catalog/" + code + "/coupon",
    { method: "POST", body: JSON.stringify({ version: 2, coupon: "CASA20" }) },
    "",
  );
  expect(await response.json()).toEqual({ received: true });
});

it("envía solo la actividad de la vitrina local sin credenciales ni datos de contacto", async () => {
  vi.stubEnv("SOMA_LOCAL_CATALOG", "0");
  expect((await visit(post("{}"), { params })).status).toBe(404);
  vi.stubEnv("SOMA_LOCAL_CATALOG", "1");
  const payload = { visit: product, version: 1, seen: [product], added: [] };
  vi.mocked(backendFetch).mockResolvedValueOnce(Response.json({ private: "dato" }));
  const response = await visit(post(JSON.stringify({ ...payload, phone: "privado" })), { params });
  expect(response.status).toBe(204);
  expect(backendFetch).toHaveBeenCalledWith(
    "/catalog/" + code + "/visit",
    { method: "POST", body: JSON.stringify(payload) },
    "",
  );
});

it("acepta indicaciones por producto y limita el tamaño total del carrito", async () => {
  vi.stubEnv("SOMA_LOCAL_CATALOG", "1");
  const items = Array.from({ length: 30 }, () => ({
    product: crypto.randomUUID(), quantity: 1, instruction: "á".repeat(160),
  }));
  const body = JSON.stringify({ items });
  vi.mocked(backendFetch).mockResolvedValueOnce(Response.json({ tracking: product }));
  expect((await POST(post(body), { params })).status).toBe(200);
  expect(backendFetch).toHaveBeenCalledWith("/catalog/" + code + "/cart", { method: "POST", body }, "");
  expect((await POST(post(JSON.stringify({ items, extra: "x".repeat(41000) })), { params })).status).toBe(413);
  expect(backendFetch).toHaveBeenCalledTimes(1);
});
