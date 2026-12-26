import sharp, { type OverlayOptions } from "sharp";
import QRCode from "qrcode";
import type { Shop } from "../Store";
import { postPath, type Post, type Template } from "../publicaciones/posts";
import { lettering } from "./lettering";

const palettes = {
  food: ["#fff2da", "#54231b", "#ffd070"],
  fashion: ["#f2f0ec", "#1e1b21", "#dbd1c9"],
  craft: ["#f6ead5", "#513827", "#e6b48a"],
  services: ["#eef5fa", "#102e45", "#a2e7de"],
} as const;
type Poster = {
  template: Template;
  shop: Shop;
  post: Post;
  photo?: Buffer;
  link: string;
  width: number;
  height: number;
  dark: boolean;
  modern: boolean;
  reverse: boolean;
  accent: string;
};
type Rect = [x: number, y: number, w: number, h: number];
const svg = (w: number, h: number, body: string) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`);

export async function renderPoster({
  template,
  shop,
  post,
  photo,
  link,
  width: w,
  height: h,
  dark,
  modern,
  reverse,
  accent,
}: Poster) {
  const [base, deep, highlight] = palettes[template];
  const paper = dark ? deep : modern ? "#ffffff" : base;
  const ink = dark ? base : deep;
  const wide = w > h,
    story = h > w;
  const safe = story ? 200 : 0;
  const layers: OverlayOptions[] = [];
  // Move elements across the canvas without reflecting type, the photo or the QR.
  const left = (x: number, width: number) => (reverse ? w - x - width : x);
  function add(input: Buffer, x: number, y: number, width: number) {
    layers.push({ input, left: left(x, width), top: y });
  }
  function box([x, y, width, height]: Rect, fill: string, r = 0) {
    add(svg(width, height, `<rect width="100%" height="100%" rx="${r}" fill="${fill}"/>`), x, y, width);
  }
  async function text(
    value: string,
    font: string,
    [x, y, width, height]: Rect,
    color: string = ink,
    center = false,
    singleLine = false,
  ) {
    const { data, info } = await lettering(value, font, width, height, color, singleLine);
    layers.push({
      input: data,
      left: left(x, width) + (center ? Math.round((width - info.width) / 2) : 0),
      top: y + Math.round((height - info.height) / 2),
    });
  }
  async function picture([x, y, width, height]: Rect, mask?: string) {
    const source = photo ? sharp(photo) : undefined;
    const transparent = source && (await source.metadata()).hasAlpha;
    const art = source
      ? source
          .resize(width, height, transparent ? { fit: "contain", background: highlight } : { fit: "cover" })
          .flatten({ background: highlight })
      : sharp(
          svg(
            width,
            height,
            `<rect width="100%" height="100%" fill="${accent}"/>
      <g fill="none" stroke="white" opacity=".36" stroke-width="4">
      ${Array.from({ length: 20 }, (_, i) => `<ellipse cx="${width / 2}" cy="${height / 2}" rx="${width * 0.47}" ry="${height * 0.19}" transform="rotate(${9 * i} ${width / 2} ${height / 2})"/>`).join("")}</g>`,
          ),
        );
    if (mask) art.ensureAlpha().composite([{ input: svg(width, height, mask), blend: "dest-in" }]);
    add(await art.png().toBuffer(), x, y, width);
  }
  async function brand(x: number, y: number, width: number) {
    const gap = shop.logo ? 102 : 0;
    if (shop.logo) {
      box([x, y, 84, 84], shop.profile?.logoBackground === "dark" ? "#222222" : "#ffffff", 16);
      const logo = await sharp(Buffer.from(shop.logo, "base64"))
        .resize(76, 76, { fit: "contain", background: "#00000000" })
        .png()
        .toBuffer();
      add(logo, x + 4, y + 4, 76);
    }
    box([x + gap, y + 3, 56, 7], dark ? highlight : accent);
    await text(shop.name, "Sans Bold 32", [x + gap, y + 19, width - gap, 64]);
  }
  async function qr(x: number, y: number, size: number) {
    box([x - 7, y - 7, size + 14, size + 14], "#ffffff", 18);
    const code = await QRCode.toBuffer(link + postPath(post, template), {
      width: size,
      margin: 4,
      errorCorrectionLevel: "M",
    });
    add(code, x, y, size);
  }
  const url = link.replace(/^https?:\/\//, "");
  const titleFont = modern
    ? "Sans Bold 77"
    : template === "fashion"
      ? "Serif Italic 86"
      : template === "services"
        ? "Sans Bold 75"
        : "Serif Bold 79";
  const priceFont = "Sans Bold 54";
  const detail =
    post.kind === "product" && Array.from(post.detail).length > 98
      ? Array.from(post.detail).slice(0, 95).join("") + "…"
      : post.detail;

  if (template === "fashion") {
    const split = wide ? 620 : 516;
    const foot = h - safe - (wide ? 0 : 236);
    await picture([split, 0, w - split, wide ? h : foot]);
    const tw = split - 96;
    await brand(48, 40 + safe, tw);
    const rule = wide ? 150 : safe + 164;
    box([48, rule, tw, 2], ink);
    const baseline = wide ? 356 : foot - (story ? 434 : 292);
    await text(post.title, titleFont, [48, rule + 24, tw, baseline - rule - 38]);
    await text(post.lead, "Serif 46", [48, baseline, tw, 90], ink, false, true);
    await text(detail, "Sans 25", [48, baseline + 104, tw, wide ? 78 : 138]);
    if (!wide) {
      box([0, foot, w, h - foot], ink);
      await text("V E R   C A T Á L O G O   ↗", "Sans Bold 29", [50, foot + 32, 690, 72], paper);
      await text(url, "Sans 24", [50, foot + 112, 690, 78], paper);
      await qr(798, foot - 50, 238);
    } else {
      await qr(952, 382, 208);
      await text(url, "Sans Bold 23", [48, 560, tw, 46]);
    }
  } else if (template === "services") {
    const r = wide ? 470 : story ? 670 : 462;
    const px = w - r - 48,
      py = wide ? 42 : safe + 36;
    box([0, 0, w, wide ? 350 : py + Math.round(r * 0.51)], dark ? "#1a4357" : highlight);
    await picture([px, py, r, r], `<circle cx="${r / 2}" cy="${r / 2}" r="${r / 2}"/>`);
    await brand(52, py + 14, px - 85);
    const mark = svg(
      88,
      88,
      `<circle cx="44" cy="44" r="43" fill="${ink}"/><path d="M26 62L61 27M27 27H61V61" stroke="${paper}" stroke-width="6" fill="none"/>`,
    );
    add(mark, wide ? 620 : px + 14, py + r - 108, 88);
    const y = wide ? 155 : py + r + (story ? 106 : 18);
    const tw = wide ? 550 : 685;
    await text(post.title, titleFont, [52, y, tw, wide ? 170 : 183]);
    await text(post.lead, priceFont, [52, y + 194, tw, 91], ink, false, true);
    await text(detail, "Sans 24", [52, y + 301, tw, 86]);
    box([52, y + 406, tw, 3], dark ? highlight : accent);
    await text(url, "Sans Bold 24", [52, y + 420, tw, 52]);
    await qr(wide ? 939 : 780, wide ? 374 : y + 78, wide ? 218 : 248);
  } else {
    const food = template === "food";
    const panel = wide ? 0 : story ? 1080 : 492;
    const x = 52,
      y = wide ? 30 : panel + 24;
    const tw = wide ? 562 : 672;
    if (food) {
      const pw = wide ? 536 : w,
        ph = wide ? h : panel;
      box([w - pw, 0, pw, ph], highlight);
      await picture([w - pw, 0, pw, ph]);
      const wave = Array.from(
        { length: Math.ceil((wide ? ph : pw) / 48) + 1 },
        (_, i) => `<circle cx="${wide ? 24 : i * 48}" cy="${wide ? i * 48 : 24}" r="24" fill="${paper}"/>`,
      ).join("");
      add(
        svg(wide ? 48 : pw, wide ? ph : 48, wave),
        wide ? w - pw - 24 : 0,
        wide ? 0 : ph - 24,
        wide ? 48 : pw,
      );
    } else {
      const pw = wide ? 458 : story ? 822 : 646,
        ph = wide ? 546 : panel - safe - 46;
      const px = wide ? 692 : (w - pw) / 2,
        py = wide ? 42 : safe + 28;
      const arch = (width: number, height: number) =>
        `M0 ${height}V${width / 2}a${width / 2} ${width / 2} 0 0 1 ${width} 0V${height}Z`;
      add(
        svg(
          pw + 36,
          ph + 36,
          `<path transform="translate(2 2)" d="${arch(pw + 32, ph + 32)}" fill="none" stroke="${ink}" stroke-width="3"/>`,
        ),
        px - 18,
        py - 18,
        pw + 36,
      );
      await picture([px, py, pw, ph], `<path d="${arch(pw, ph)}"/>`);
      if (!wide) {
        const flower = svg(
          108,
          108,
          `<g fill="none" stroke="${ink}" stroke-width="2">${Array.from({ length: 8 }, (_, i) => `<ellipse cx="54" cy="30" rx="10" ry="23" transform="rotate(${45 * i} 54 54)"/>`).join("")}</g>`,
        );
        for (const sx of [Math.floor(px / 2) - 54, w - Math.floor(px / 2) - 54])
          add(flower, sx, py + Math.floor(ph / 2) - 54, 108);
      }
    }
    await brand(x, y + 8, tw);
    await text(post.title, titleFont, [x, y + 110, tw, 166]);
    if (food) box([x, y + 294, tw, 86], highlight, 43);
    else box([x, y + 289, tw, 2], ink);
    await text(post.lead, priceFont, [x + 18, y + 303, tw - 36, 68], food ? deep : ink, food, true);
    await text(detail, "Sans 24", [x, y + 398, tw, 78]);
    await text(url, "Sans Bold 22", [x, y + 491, wide ? tw : 950, 52]);
    await qr(wide ? 924 : 780, wide ? 370 : y + 131, wide ? 206 : 244);
  }
  return sharp({ create: { width: w, height: h, channels: 3, background: paper } })
    .composite(layers)
    .png()
    .toBuffer();
}
