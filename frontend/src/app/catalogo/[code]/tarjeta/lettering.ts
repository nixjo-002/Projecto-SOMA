import sharp from "sharp";

export async function lettering(
  value: string,
  font: string,
  width: number,
  height: number,
  color: string,
  singleLine = false,
) {
  const safe = value
    .replace(/\p{Cc}/gu, " ")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  return sharp({
    text: {
      text: '<span foreground="' + color + '">' + safe + "</span>",
      font,
      width: singleLine ? undefined : width,
      wrap: "word-char",
      rgba: true,
    },
  })
    .resize({ width, height, fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer({ resolveWithObject: true });
}
