import sharp from "sharp";
import { expect, it } from "vitest";
import { adjustments, preparePhoto } from "../app/catalogo/[code]/tarjeta/photo";
const edit = (query = "") => adjustments(new URLSearchParams(query));
const solid = (width: number, height: number, color: string) =>
  sharp({ create: { width, height, channels: 3, background: color } })
    .png()
    .toBuffer();

it("limita los parámetros de edición antes de procesar una foto", () => {
  expect(edit("x=101&y=-101&zoom=800&light=NaN&color=0.1&detail=-1&warmth=999&auto=yes")).toEqual(edit());
});
it("recupera luz en medios tonos sin cambiar el archivo de origen", async () => {
  const original = await solid(60, 60, "#444444");
  const copy = Buffer.from(original);
  const result = await preparePhoto(original, 60, 60, edit("auto=1"));
  const [r, g, b] = await result.raw().toBuffer();
  expect(r).toBeGreaterThan(72);
  expect(r).toBe(g);
  expect(g).toBe(b);
  expect(original.equals(copy)).toBe(true);
});
it("permite desplazar el recorte, acercar y mostrar el original completo sobre un fondo suave", async () => {
  const photo = await sharp(await solid(300, 100, "#ff0000"))
    .composite([{ input: await solid(100, 100, "#0000ff"), left: 200, top: 0 }])
    .removeAlpha()
    .png()
    .toBuffer();
  const left = await preparePhoto(photo, 100, 100, edit("x=-100&zoom=250"));
  const right = await preparePhoto(photo, 100, 100, edit("x=100&zoom=250"));
  expect((await left.raw().toBuffer())[0]).toBe(255);
  expect((await right.raw().toBuffer())[2]).toBe(255);
  const full = await preparePhoto(photo, 150, 200, edit("fit=1&detail=30&light=5"));
  const { data, info } = await full.raw().toBuffer({ resolveWithObject: true });
  expect(info).toMatchObject({ width: 150, height: 200 });
  expect(data[(100 * 150 + 10) * info.channels]).toBeGreaterThan(240);
  expect(data[(100 * 150 + 140) * info.channels + 2]).toBeGreaterThan(240);
});
