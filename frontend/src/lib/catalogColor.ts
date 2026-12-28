// Choose a legible foreground for the exact brand color and a deeper tone for white labels.
function brightness(rgb: number[]) {
  const [r, g, b] = rgb
    .map((n) => n / 255)
    .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function catalogColor(color: string) {
  if (!/^#[a-f0-9]{6}$/i.test(color)) return {};
  let rgb = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
  const text = brightness(rgb) > 0.179 ? "#000" : "#fff";
  while (brightness(rgb) > 0.18) rgb = rgb.map((n) => Math.floor(n * 0.94));
  return {
    "--brand": color,
    "--brand-text": text,
    "--accent": "#" + rgb.map((n) => n.toString(16).padStart(2, "0")).join(""),
  };
}
