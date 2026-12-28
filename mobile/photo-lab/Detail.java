package site.bancasoma.photolab;

import android.graphics.Bitmap;
import android.graphics.Color;

final class Detail {
  // Estimate a small white-balance correction from near-neutral highlights.
  // Ignore clipped white frames and sample inside the photo to avoid corner badges.
  static Bitmap scene(Bitmap src, boolean sharp) {
    int w = src.getWidth(), h = src.getHeight();
    int[] row = new int[w];
    long reds = 0, blues = 0, bright = 0, total = 0, n = 0;
    for (int y = h / 6; y < h - h / 8; y += 5) {
      src.getPixels(row, 0, w, 0, y, w, 1);
      for (int x = w / 7; x < w - w / 7; x += 5) {
        int p = row[x], r = Color.red(p), g = Color.green(p), b = Color.blue(p);
        if (Color.alpha(p) < 255 || Math.min(r, Math.min(g, b)) >= 248)
          continue;
        total += luma(p);
        n++;
        if (g > 166 && g < 244 && Math.abs(r - g) < 27 && Math.abs(b - g) < 27) {
          reds += g - r;
          blues += g - b;
          bright++;
        }
      }
    }
    float mean = total / (float) Math.max(1, n);
    float exposure = Math.max(.095f, Math.min(.26f, (196 - mean) / 290f));
    float red = Math.max(-.05f, Math.min(.05f, reds / (float) Math.max(50, bright) / 290f));
    float blue = Math.max(-.05f, Math.min(.05f, blues / (float) Math.max(50, bright) / 290f));
    int[][] lut = new int[3][256];
    for (int c = 0; c < 3; c++)
      for (int i = 0; i < 256; i++) {
        float t = i / 255f;
        float balance = c == 0 ? red : c == 2 ? blue : 0;
        float value = t + t * (1 - t) * (exposure + .49f * (2 * t - 1))
            + balance * t * Math.min(1, (1 - t) * 6);
        lut[c][i] = Math.min(255, Math.max(0, Math.round(255 * value)));
      }
    Bitmap lit = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
    for (int y = 0; y < h; y++) {
      src.getPixels(row, 0, w, 0, y, w, 1);
      for (int x = 0; x < w; x++) {
        int p = row[x];
        row[x] = Color.argb(
            Color.alpha(p), lut[0][Color.red(p)], lut[1][Color.green(p)], lut[2][Color.blue(p)]);
      }
      lit.setPixels(row, 0, w, 0, y, w, 1);
    }
    if (!sharp)
      return lit;
    Bitmap out = enhance(lit);
    lit.recycle();
    return out;
  }

  private static int luma(int p) {
    return (54 * Color.red(p) + 183 * Color.green(p) + 19 * Color.blue(p)) >> 8;
  }

  // Five scanlines, independent of image height. Limit the correction to local
  // luminance extrema so lettering gets sharper without bright or dark outlines.
  static Bitmap enhance(Bitmap src) {
    int w = src.getWidth(), h = src.getHeight();
    Bitmap result = src.copy(Bitmap.Config.ARGB_8888, true);
    if (w < 5 || h < 5)
      return result;
    int[][] lines = new int[5][w];
    int[] row = new int[w];
    for (int y = 0; y < h; y++) {
      src.getPixels(row, 0, w, 0, y, w, 1);
      int[] next = lines[y % 5];
      for (int x = 0; x < w; x++) next[x] = Color.alpha(row[x]) == 255 ? luma(row[x]) : -1;
      if (y < 4)
        continue;
      src.getPixels(row, 0, w, 0, y - 2, w, 1);
      int[] a = lines[(y + 1) % 5], b = lines[(y + 2) % 5], mid = lines[(y + 3) % 5],
            d = lines[(y + 4) % 5];
      for (int x = 2; x < w - 2; x++) {
        int center = mid[x], left = mid[x - 1], right = mid[x + 1], up = b[x], down = d[x];
        int min = Math.min(Math.min(left, right), Math.min(up, down));
        int max = Math.max(Math.max(left, right), Math.max(up, down));
        if (center < 0 || min < 0 || a[x] < 0 || next[x] < 0 || mid[x - 2] < 0 || mid[x + 2] < 0)
          continue;
        int diff =
            12 * center - 2 * (left + right + up + down) - a[x] - next[x] - mid[x - 2] - mid[x + 2];
        if (Math.abs(diff) < 32)
          continue;
        int p = row[x], r = Color.red(p), g = Color.green(p), blue = Color.blue(p);
        int delta = Math.min(15, (Math.abs(diff) - 32) / 14);
        if (diff < 0)
          delta =
              -Math.min(delta, Math.min(Math.max(0, center - min), Math.min(r, Math.min(g, blue))));
        else
          delta = Math.min(
              delta, Math.min(Math.max(0, max - center), 255 - Math.max(r, Math.max(g, blue))));
        row[x] = Color.rgb(r + delta, g + delta, blue + delta);
      }
      result.setPixels(row, 0, w, 0, y - 2, w, 1);
    }
    return result;
  }

  // Joint upsampling: consult the original pixel and nearby foreground/background
  // samples only inside the model's transition band. Preserve existing transparency.
  static void refine(Bitmap output, Bitmap source, int[] samples, int[] alpha, int n) {
    int w = source.getWidth(), h = source.getHeight();
    int[] row = new int[w], original = new int[w];
    for (int y = 0; y < h; y++) {
      output.getPixels(row, 0, w, 0, y, w, 1);
      boolean loaded = false;
      float fy = (y + .5f) * n / h - .5f;
      int gy = Math.round(fy);
      for (int x = 0; x < w; x++) {
        int opacity = Color.alpha(row[x]);
        if (opacity == 0 || opacity == 255)
          continue;
        if (!loaded) {
          source.getPixels(original, 0, w, 0, y, w, 1);
          loaded = true;
        }
        int p = original[x];
        if (Color.alpha(p) != 255)
          continue;
        float fx = (x + .5f) * n / w - .5f;
        int gx = Math.round(fx);
        float sum = 0, total = 0;
        for (int j = Math.max(0, gy - 2); j <= Math.min(n - 1, gy + 2); j++) {
          for (int k = Math.max(0, gx - 2); k <= Math.min(n - 1, gx + 2); k++) {
            int index = j * n + k, c = samples[index];
            int r = Color.red(p) - Color.red(c), g = Color.green(p) - Color.green(c),
                b = Color.blue(p) - Color.blue(c);
            float dist = (j - fy) * (j - fy) + (k - fx) * (k - fx);
            float support = Math.max(0, 1 - dist / 6.25f);
            float weight = support * support / ((1 + dist) * (400 + r * r + g * g + b * b));
            sum += weight * Color.alpha(alpha[index]);
            total += weight;
          }
        }
        float estimate = sum / total;
        int adjusted = Math.round(.4f * opacity + .6f * estimate);
        adjusted = Math.max(0, Math.min(255, (adjusted - 24) * 255 / 207));
        row[x] = (p & 0xffffff) | (adjusted << 24);
      }
      if (loaded)
        output.setPixels(row, 0, w, 0, y, w, 1);
    }
  }
}
