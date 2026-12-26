import sharp from "sharp";

function number(params: URLSearchParams, key: string, min: number, max: number, fallback = 0) {
  const n = Number(params.get(key));
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}
export function adjustments(params: URLSearchParams) {
  return {
    auto: params.get("auto") === "1",
    fit: params.get("fit") === "1",
    zoom: number(params, "zoom", 100, 250, 100),
    x: number(params, "x", -100, 100),
    y: number(params, "y", -100, 100),
    light: number(params, "light", -50, 50),
    color: number(params, "color", -50, 50),
    warmth: number(params, "warmth", -50, 50),
    detail: number(params, "detail", 0, 50),
  };
}
type Edit = ReturnType<typeof adjustments>;

// Sample the visible area, ignoring transparent pixels. Bound the lift on dark
// images and leave headroom for specular highlights and pale backgrounds.
function tone(data: Buffer, edit: Edit) {
  const histogram = new Uint32Array(256);
  let count = 0;
  if (edit.auto) {
    for (let i = 0; i < data.length; i += 4 * 13) {
      if (data[i + 3] < 128) continue;
      histogram[(54 * data[i] + 183 * data[i + 1] + 19 * data[i + 2]) >> 8]++;
      count++;
    }
  }
  function percentile(fraction: number) {
    let seen = 0;
    for (let i = 0; i < 256; i++) {
      seen += histogram[i];
      if (seen >= count * fraction) return i;
    }
    return 255;
  }
  const median = count ? percentile(0.5) : 128;
  const lift = count ? Math.min(38, Math.max(-12, (136 - median) * 0.42)) : 0;
  const contrast = count
    ? Math.max(0, Math.min(0.2, (210 - (percentile(0.975) - percentile(0.025))) / 450))
    : 0;
  const saturation = 1 + edit.color / 100 + (count ? 0.06 : 0);
  const warmth = edit.warmth * 0.48;
  const curve = new Float32Array(256);
  for (let n = 0; n < 256; n++) {
    const t = n / 255;
    curve[n] = 4 * t * (1 - t) * (lift + edit.light + (n - median) * contrast);
  }
  const clip = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2];
    const l = (54 * r + 183 * g + 19 * b) >> 8;
    const out = l + curve[l],
      t = warmth * (1 - Math.abs(l - 128) / 128);
    data[i] = clip(out + (r - l) * saturation + t);
    data[i + 1] = clip(out + (g - l) * saturation);
    data[i + 2] = clip(out + (b - l) * saturation - t);
  }
}

export async function preparePhoto(
  photo: Buffer,
  width: number,
  height: number,
  edit: Edit,
  background?: string,
) {
  const source = sharp(photo, { limitInputPixels: 24000000 });
  const meta = await source.metadata();
  const contain = edit.fit || (background && meta.hasAlpha && edit.zoom === 100);
  const scale = edit.zoom / 100;
  const ratio = contain ? meta.width / meta.height : width / height;
  const w = Math.max(1, Math.round(Math.min(meta.width, meta.height * ratio) / scale));
  const h = Math.max(1, Math.round(Math.min(meta.height, meta.width / ratio) / scale));
  const left = Math.round(((meta.width - w) * (edit.x + 100)) / 200);
  const top = Math.round(((meta.height - h) * (edit.y + 100)) / 200);
  const image = source
    .extract({ left, top, width: w, height: h })
    .resize(width, height, { fit: contain ? "inside" : "fill" });
  let pixels = image;
  if (edit.auto || edit.light || edit.color || edit.warmth) {
    const { data, info } = await image
      .toColourspace("srgb")
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    tone(data, edit);
    pixels = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } });
  }
  const strength = edit.detail + (edit.auto ? 10 : 0);
  if (strength) pixels.sharpen({ sigma: 1.1, m1: 0.3 + strength / 80, m2: 0.7 + strength / 28 });
  if (!contain) return pixels;
  const foreground = await pixels.png().toBuffer();
  const frame = edit.fit
    ? sharp(photo)
        .flatten({ background: background ?? "#eee9e0" })
        .resize(width, height)
        .blur(28)
        .modulate({ brightness: 0.76, saturation: 0.74 })
    : sharp({ create: { width, height, channels: 3, background: background ?? "#eee9e0" } });
  return sharp(
    await frame
      .composite([{ input: foreground, gravity: "centre" }])
      .png()
      .toBuffer(),
  );
}
