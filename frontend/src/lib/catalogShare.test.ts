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

it("usa solo la foto publicada, conserva el QR independiente y adapta los formatos", async () => {
  vi.stubEnv("SOMA_LOCAL_CATALOG", "1");
  const id = "a5b16ee7-5f4a-4726-af7a-702863fec19f";
  const shop = { name: "Café", intro: "Hecho a mano", theme: "miel", profile: { cardImage: id } };
  const photo = await sharp({ create: { width: 30, height: 30, channels: 3, background: "#ff0000" } })
    .jpeg()
    .toBuffer();
  vi.mocked(backendFetch).mockImplementation(async (path) =>
    path === "/catalog/" + code + "/photo/" + id
      ? new Response(new Uint8Array(photo))
      : Response.json({ code, shop }),
  );
  await image("?qr=1");
  expect(backendFetch).toHaveBeenCalledTimes(1);
  for (const [format, width, height, x, y] of [
    ["wide", 1200, 630, 40, 40],
    ["square", 1080, 1080, 40, 800],
    ["story", 1080, 1920, 40, 1300],
  ] as const) {
    const response = await image("?layout=reverse&style=night&format=" + format + "&photo=private");
    const result = sharp(await response.arrayBuffer());
    expect(await result.metadata()).toMatchObject({ width, height });
    const pixel = await result.extract({ left: x, top: y, width: 1, height: 1 }).raw().toBuffer();
    expect(pixel[0]).toBeGreaterThan(245);
    expect(pixel[1]).toBeLessThan(10);
  }
});

it("solo permite anuncios publicados de la versión vigente y respeta fotos ocultas", async () => {
  vi.stubEnv("SOMA_LOCAL_CATALOG", "1");
  const shop = {
    name: "Casa Miel",
    version: 3,
    theme: "miel",
    items: [{ id: code, name: "Pan", price: 120, pictured: false, category: "" }],
    profile: { cardImage: code },
  };
  vi.mocked(backendFetch).mockImplementation(async () => Response.json({ code, shop }));
  for (const query of ["?post=promo-" + code, "?post=private", "?post=" + code + "&v=2"])
    expect((await image(query)).status).toBe(404);
  expect((await image("?post=" + code + "&v=3")).status).toBe(200);
  expect(backendFetch).toHaveBeenCalledTimes(4);
});

it("genera las cuatro plantillas incluso sin foto y conserva las dimensiones con texto largo", async () => {
  vi.stubEnv("SOMA_LOCAL_CATALOG", "1");
  const shop = {
    name: "Casa & Taller <Miel>",
    version: 3,
    theme: "miel",
    items: [
      {
        id: code,
        name: "Tejido artesanal con bordados personalizados para regalo",
        price: 1250,
        pictured: false,
        category: "Colección",
      },
    ],
    profile: {},
  };
  vi.mocked(backendFetch).mockImplementation(async () => Response.json({ code, shop }));
  const designs: Buffer[] = [];
  for (const template of ["food", "fashion", "craft", "services"]) {
    const response = await image(
      "?post=" + code + "&template=" + template + "&format=square&layout=reverse&style=night",
    );
    const png = await response.arrayBuffer();
    expect(await sharp(png).metadata()).toMatchObject({ width: 1080, height: 1080, format: "png" });
    expect(designs.some((other) => other.equals(Buffer.from(png)))).toBe(false);
    designs.push(Buffer.from(png));
  }

  expect(backendFetch).toHaveBeenCalledTimes(4);
});
