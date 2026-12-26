import sharp from "sharp";
import { afterEach, expect, it, vi } from "vitest";
import { GET } from "../app/catalogo/[code]/tarjeta/route";
import { catalogOrigin, publicShop } from "../app/catalogo/[code]/publicShop";
import { backendFetch } from "./backendFetch";

vi.mock("./backendFetch", () => ({ backendFetch: vi.fn() }));
const code = "521b2d18-9ac4-41bc-a667-04dcced38591";
const alias = "casa-miel";
function image(query = "") {
  return GET(
    new Request("http://localhost:3037/catalogo/casa-miel/tarjeta" + query, {
      headers: { host: "localhost:3037" },
    }),
    { params: Promise.resolve({ code: alias }) },
  );
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
it("bloquea enlaces y tarjetas locales si la tienda está pausada o la función está apagada", async () => {
  vi.stubEnv("SOMA_LOCAL_CATALOG", "0");
  expect((await image()).status).toBe(404);
  vi.stubEnv("SOMA_LOCAL_CATALOG", "1");
  for (const address of ["vista", "borrador", "../private", "abc--def"])
    expect(await publicShop(address)).toBeNull();
  expect(backendFetch).not.toHaveBeenCalled();
  vi.mocked(backendFetch).mockResolvedValueOnce(new Response(null, { status: 404 }));
  expect((await image("?qr=1")).status).toBe(404);
});
it("resuelve el código estable y genera la tarjeta y el QR sin enviar credenciales", async () => {
  vi.stubEnv("SOMA_LOCAL_CATALOG", "1");
  const shop = { name: "Miel & Café <Loja>", intro: "Tienda", theme: "miel", accent: "", logo: "" };
  vi.mocked(backendFetch).mockImplementation(async (path) =>
    Response.json(path.endsWith("by-address") ? { code, shop } : shop),
  );
  expect(await publicShop(alias)).toEqual(await publicShop(code));
  expect(backendFetch).toHaveBeenCalledWith("/catalog/casa-miel/by-address", { cache: "no-store" }, "");
  for (const [query, width, height] of [
    ["", 1200, 630],
    ["?qr=1", 960, 960],
  ] as const) {
    const response = await image(query);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await sharp(await response.arrayBuffer()).metadata()).toMatchObject({
      width,
      height,
      format: "png",
    });
  }
});
it("conserva el puerto de la red local y excluye dominios externos", () => {
  expect(catalogOrigin("192.168.1.2:3037")).toBe("http://192.168.1.2:3037");
  expect(catalogOrigin("localhost@evil.example")).toBe("http://localhost:3000");
});
