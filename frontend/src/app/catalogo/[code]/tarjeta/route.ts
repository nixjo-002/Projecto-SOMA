import { adjustments, preparePhoto } from "./photo";
import { lettering } from "./lettering";
import { renderPoster } from "./poster";
import { posts, postPath, posterTemplate, type Post } from "../publicaciones/posts";
import { backendFetch } from "@/lib/backendFetch";
import { catalogId } from "@/lib/localCatalog";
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
async function card(shop: Shop, code: string, link: string, options: URLSearchParams, post?: Post) {
  const format = options.get("format");
  const wide = format !== "square" && format !== "story";
  const story = format === "story";
  const reverse = options.get("layout") === "reverse";
  const dark = options.get("style") === "night";
  const modern = options.get("style") === "studio";
  const width = wide ? 1200 : 1080;
  const height = wide ? 630 : story ? 1920 : 1080;
  const accent = /^#[a-f\d]{6}$/i.test(shop.accent) ? shop.accent : inks[shop.theme];
  const paper = dark ? "#171c1b" : modern ? "#ffffff" : "#faf7f0";
  const ink = dark ? "#fff8eb" : "#24251f";
  const panelWidth = wide ? 480 : width;
  const panelHeight = wide ? height : story ? 960 : 480;
  const left = wide && !reverse ? width - panelWidth : 0;
  const top = !wide && reverse ? height - panelHeight : 0;
  const x = wide && reverse ? panelWidth + 60 : 60;
  const y = wide ? 0 : reverse ? (story ? 205 : 0) : panelHeight + (story ? 80 : 0);
  const layers: OverlayOptions[] = [];
  const id = post ? post.photo : shop.profile?.cardImage;
  const photo =
    id && catalogId.test(id) && catalogId.test(code)
      ? await backendFetch("/catalog/" + code + "/photo/" + id, { cache: "no-store" }, "")
      : null;
  const template = posterTemplate(options.get("template"));
  if (post && template) {
    return renderPoster({
      template,
      edit: adjustments(options),
      shop,
      post,
      width,
      height,
      dark,
      modern,
      reverse,
      accent,
      link,
      photo: photo?.ok ? Buffer.from(await photo.arrayBuffer()) : undefined,
    });
  }
  if (photo?.ok) {
    const picture = await preparePhoto(
      Buffer.from(await photo.arrayBuffer()),
      panelWidth,
      panelHeight,
      adjustments(options),
    );
    const input = await picture.png().toBuffer();
    layers.push({ input, left, top });
  } else {
    const pattern =
      Buffer.from(`<svg width="${panelWidth}" height="${panelHeight}" xmlns="http://www.w3.org/2000/svg">
   <rect width="100%" height="100%" fill="${accent}"/>
   <g fill="none" stroke="white" opacity=".26" stroke-width="3">${Array.from({ length: 24 }, (_, i) => (modern ? `<path d="M${i * 75 - 750} 0l720 960"/>` : `<circle cx="${panelWidth * 0.73}" cy="${panelHeight * 0.24}" r="${74 + i * 42}"/>`)).join("")}</g>
  </svg>`);
    layers.push({ input: pattern, left, top });
  }
  async function label(
    text: string,
    font: string,
    w: number,
    h: number,
    l: number,
    cy: number,
    center = false,
    color = ink,
  ) {
    const { data, info } = await lettering(text, font, w, h, color);
    layers.push({
      input: data,
      left: Math.round(l - (center ? info.width / 2 : 0)),
      top: Math.round(cy - info.height / 2),
    });
  }
  function box(l: number, t: number, w: number, h: number, fill: string, r = 0) {
    const input = Buffer.from(
      `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" rx="${r}" fill="${fill}"/></svg>`,
    );
    layers.push({ input, left: l, top: t });
  }
  const qrSize = wide ? (photo?.ok ? 218 : 316) : story ? 304 : 270;
  const qx = wide ? left + (photo?.ok ? panelWidth - qrSize - 36 : 82) : width - qrSize - 60;
  const qy = wide ? (photo?.ok ? height - qrSize - 36 : 120) : y + 115;
  box(qx - 6, qy - 6, qrSize + 12, qrSize + (wide && !photo?.ok ? 74 : 12), "white", 20);
  layers.push({
    input: await QRCode.toBuffer(
      link + (post ? postPath(post, posterTemplate(options.get("template"))) : ""),
      { width: qrSize, margin: 4 },
    ),
    left: qx,
    top: qy,
  });
  if (wide && !photo?.ok)
    await label("Escanea para abrir", "Sans Bold 24", 300, 40, qx + 158, 466, true, "#24251f");
  if (!wide)
    await label("Escanea para abrir", "Sans Bold 23", qrSize, 38, qx + qrSize / 2, qy + qrSize + 40, true);
  box(x, y + 54, 112, 112, shop.logo && shop.profile?.logoBackground === "dark" ? "#24251f" : "white", 24);
  if (shop.logo) {
    const logo = await sharp(Buffer.from(shop.logo, "base64"))
      .resize(98, 98, { fit: "contain", background: "#00000000" })
      .png()
      .toBuffer();
    layers.push({ input: logo, left: x + 7, top: y + 61 });
  } else
    await label(
      Array.from(shop.name.trim())[0]?.toUpperCase() || "•",
      "Serif Bold 70",
      90,
      82,
      x + 56,
      y + 110,
      true,
      "#24251f",
    );
  const textWidth = wide ? 600 : qx - x - 42;
  const titleFont = modern ? "Sans Bold 69" : "Serif Bold 76";
  if (post) {
    await label(shop.name, "Sans Bold 34", textWidth - 143, 74, x + 139, y + 108);
    await label(post.title, titleFont, textWidth, 154, x, y + 261);
    await label(post.lead, "Sans Bold 44", textWidth, 68, x, y + 389);
    await label(post.detail, "Sans 23", textWidth, 53, x, y + 457);
  } else {
    await label("C A T Á L O G O   /   S O M A", "Sans Bold 18", 434, 30, x + 139, y + 110);
    await label(shop.name, titleFont, textWidth, 164, x, y + 277);
    const intro = Array.from(tagline(shop));
    await label(
      intro.length > 78 ? intro.slice(0, 75).join("").trimEnd() + "…" : intro.join(""),
      "Sans 30",
      textWidth,
      84,
      x,
      y + 424,
    );
  }
  box(x, y + 493, modern ? textWidth : 98, 5, dark ? "#e5bd83" : accent);
  await label(link.replace(/^https?:\/\//, ""), "Sans Bold 24", wide ? 604 : 960, 60, x, y + 548);
  return sharp({ create: { width, height, channels: 3, background: paper } })
    .composite(layers)
    .png()
    .toBuffer();
}
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const data = await publicShop(code);
  if (!data) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  const link = catalogOrigin(request.headers.get("host")) + "/catalogo/" + code;
  const options = new URL(request.url).searchParams;
  const key = options.get("post");
  const post = key ? posts(data.shop).find((p) => p.key === key) : undefined;
  if (key !== null && (!post || (options.has("v") && options.get("v") !== String(data.shop.version))))
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  const png =
    options.get("qr") === "1"
      ? await QRCode.toBuffer(link + (post ? postPath(post, posterTemplate(options.get("template"))) : ""), {
          width: 960,
          margin: 4,
        })
      : await card(data.shop, data.code, link, options, post);
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" },
  });
}
