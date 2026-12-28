// Only called with a small, downsampled copy of the logo.
export function logoPalette(pixels: Uint8ClampedArray) {
  const bins = new Map<number, number[]>();
  let visible = 0,
    light = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2];
    if (pixels[i + 3] < 128) continue;
    visible++;
    if (0.213 * r + 0.715 * g + 0.072 * b > 185) light++;
    if (Math.min(r, g, b) > 236) continue;
    const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
    const bin = bins.get(key) ?? [0, 0, 0, 0];
    bin[0] += r;
    bin[1] += g;
    bin[2] += b;
    bin[3]++;
    bins.set(key, bin);
  }
  const ranked = Array.from(bins.values(), ([r, g, b, n]) => {
    const rgb = [r, g, b].map((x) => Math.round(x / n));
    const saturation = Math.max(...rgb) - Math.min(...rgb);
    return { rgb, n, score: n * (0.12 + saturation / 80) };
  }).sort((a, b) => b.score - a.score);
  const selected: number[][] = [];
  for (const { rgb, n } of ranked) {
    if (n < visible * 0.003 || selected.some((other) => Math.hypot(...rgb.map((v, i) => v - other[i])) < 65))
      continue;
    selected.push(rgb);
    if (selected.length === 3) break;
  }
  return {
    colors: selected.map((rgb) => "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("")),
    background: light > visible * 0.65 ? "dark" : "light",
  };
}
