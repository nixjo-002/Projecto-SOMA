import sharp, { type OverlayOptions } from "sharp";
import QRCode from "qrcode";
import { catalogOrigin, publicShop, tagline } from "../publicShop";
import type { Shop } from "../Store";

const inks = {
  miel: "#874321",
  bosque: "#185640",
  lino: "#625246",
  ebano: "#28202c",
  brasa: "#ac341c",
  estudio: "#4b438b",
  costa: "#006678",
  tinta: "#232d48",
};
async function lettering(value: string, font: string, width: number, height: number, color: string) {
  const safe = value
    .replace(/\p{Cc}/gu, " ")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  return sharp({
    text: {
      text: '<span foreground="' + color + '">' + safe + "</span>",
      font,
      width,
      wrap: "word-char",
      rgba: true,
    },
  })
    .resize({ width, height, fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer({ resolveWithObject: true });
}
async function card(shop: Shop, link: string, qr: Buffer) {
  const accent = /^#[a-f\d]{6}$/i.test(shop.accent) ? shop.accent : inks[shop.theme];
  const ink = "#24251f";
  const bg = Buffer.from(`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
 <rect width="1200" height="630" fill="#faf7f0"/>
 <path d="M750 0H1200V630H750Z" fill="${accent}"/>
 <g fill="none" stroke="white" opacity=".23" stroke-width="2">${Array.from({ length: 12 }, (_, i) => `<circle cx="1112" cy="80" r="${140 + i * 39}"/>`).join("")}</g>
 <rect x="801" y="110" width="348" height="410" rx="32" fill="white"/>
 <rect x="64" y="49" width="122" height="122" rx="28" fill="${shop.logo && shop.profile?.logoBackground === "dark" ? ink : "white"}"/>
 <path stroke="${accent}" stroke-width="4" d="M66 499H164"/>
 </svg>`);
  const overlays: OverlayOptions[] = [{ input: qr, left: 817, top: 121 }];
  async function label(
    text: string,
    font: string,
    width: number,
    height: number,
    x: number,
    y: number,
    center = false,
  ) {
    const { data, info } = await lettering(text, font, width, height, ink);
    overlays.push({
      input: data,
      left: Math.round(x - (center ? info.width / 2 : 0)),
      top: Math.round(y - info.height / 2),
    });
  }
  if (shop.logo) {
    const logo = await sharp(Buffer.from(shop.logo, "base64"))
      .resize(104, 104, { fit: "contain", background: "#00000000" })
      .png()
      .toBuffer();
    overlays.push({ input: logo, left: 73, top: 58 });
  } else
    await label(
      Array.from(shop.name.trim())[0]?.toUpperCase() || "•",
      "Serif Bold 74",
      96,
      86,
      125,
      110,
      true,
    );
  await label("C A T Á L O G O   /   S O M A", "Sans Bold 19", 470, 30, 215, 110);
  await label(shop.name, "Serif Bold 76", 630, 166, 64, 283);
  const intro = tagline(shop);
  await label(intro.length > 78 ? intro.slice(0, 75).trimEnd() + "…" : intro, "Sans 30", 618, 84, 66, 428);
  await label(link.replace(/^https?:\/\//, ""), "Sans Bold 24", 640, 62, 66, 556);
  await label("Escanea para abrir", "Sans Bold 24", 300, 40, 975, 467, true);
  return sharp(bg).composite(overlays).png().toBuffer();
}
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const data = await publicShop(code);
  if (!data) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  const link = catalogOrigin(request.headers.get("host")) + "/catalogo/" + code;
  const only = new URL(request.url).searchParams.get("qr") === "1";
  const qr = await QRCode.toBuffer(link, { width: only ? 960 : 316, margin: 4, errorCorrectionLevel: "M" });
  const png = only ? qr : await card(data.shop, link, qr);
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" },
  });
}
