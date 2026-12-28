// Compare thumbnails at a common scale. Prefer visible detail near the centre
// and penalize clipped highlights/shadows and crops that lose most of the frame.
export function coverScore(pixels: Uint8ClampedArray, size: number, aspect: number) {
  let detail = 0,
    weight = 0,
    clipped = 0;
  const light = new Float32Array(size * size);
  for (let i = 0; i < light.length; i++) {
    const p = i * 4;
    const value =
      pixels[p + 3] < 128 ? 255 : 0.213 * pixels[p] + 0.715 * pixels[p + 1] + 0.072 * pixels[p + 2];
    light[i] = value;
    if (value < 12 || value > 245) clipped++;
    const x = i % size,
      y = Math.floor(i / size);
    if (!x || !y) continue;
    const w = Math.abs(x - size / 2) < size * 0.3 && Math.abs(y - size / 2) < size * 0.3 ? 3 : 1;
    weight += w;
    detail += w * Math.min(70, Math.abs(value - light[i - 1]) + Math.abs(value - light[i - size]));
  }
  return Math.round(
    100 * (detail / (70 * weight)) * (1 - clipped / light.length) * Math.sqrt(Math.min(aspect, 1 / aspect)),
  );
}
