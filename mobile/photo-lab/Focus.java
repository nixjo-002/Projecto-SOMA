package site.bancasoma.photolab;

import android.graphics.*;

final class Focus {
  private static int limit(int n) {
    return Math.max(0, Math.min(n, 255));
  }
  private static int luma(int p) {
    return (54 * Color.red(p) + 183 * Color.green(p) + 19 * Color.blue(p)) >> 8;
  }

  // Coarse, normalized blur. Exclude the subject from every background sample
  // so that bright icing cannot bleed into the wall around it.
  private static Bitmap background(Bitmap src, Bitmap mask) {
    int w = src.getWidth(), h = src.getHeight();
    int step = Math.max(1, Math.max(w, h) / 60);
    int cols = (w + step - 1) / step, rows = (h + step - 1) / step;
    int[][] bins = new int[cols * rows][4];
    int[] rgb = new int[w], alpha = new int[w];
    for (int y = 0; y < h; y += 3) {
      src.getPixels(rgb, 0, w, 0, y, w, 1);
      mask.getPixels(alpha, 0, w, 0, y, w, 1);
      for (int x = 0; x < w; x += 3) {
        int p = rgb[x];
        if (Color.alpha(alpha[x]) > 20 || Color.alpha(p) < 240)
          continue;
        int[] bin = bins[y / step * cols + x / step];
        bin[0] += Color.red(p);
        bin[1] += Color.green(p);
        bin[2] += Color.blue(p);
        bin[3]++;
      }
    }
    int[] tile = new int[cols * rows];
    for (int y = 0; y < rows; y++)
      for (int x = 0; x < cols; x++) {
        float r = 0, g = 0, b = 0, count = 0;
        for (int j = Math.max(0, y - 5); j <= Math.min(rows - 1, y + 5); j++)
          for (int i = Math.max(0, x - 5); i <= Math.min(cols - 1, x + 5); i++) {
            float weight = (float) Math.exp(-((j - y) * (j - y) + (i - x) * (i - x)) / 6f);
            int[] bin = bins[j * cols + i];
            r += weight * bin[0];
            g += weight * bin[1];
            b += weight * bin[2];
            count += weight * bin[3];
          }
        if (count == 0) {
          tile[y * cols + x] = 0xff574940;
          continue;
        }
        float grey = (r + g + b) / (3 * count);
        tile[y * cols + x] = Color.rgb(limit((int) (r / count * .54f + grey * .21f + 14)),
            limit((int) (g / count * .52f + grey * .21f + 9)),
            limit((int) (b / count * .5f + grey * .21f + 6)));
      }
    return Bitmap.createBitmap(tile, cols, rows, Bitmap.Config.ARGB_8888);
  }

  private static int mean(int[] integral, int stride, int h, int x, int y, int radius) {
    int left = Math.max(0, x - radius), right = Math.min(stride - 1, x + radius + 1);
    int top = Math.max(0, y - radius), bottom = Math.min(h, y + radius + 1);
    int sum = integral[bottom * stride + right] - integral[top * stride + right]
        - integral[bottom * stride + left] + integral[top * stride + left];
    return sum / ((right - left) * (bottom - top));
  }

  static Bitmap render(Bitmap src, Bitmap mask, boolean sharp) {
    int w = src.getWidth(), h = src.getHeight();
    Bitmap tile = background(src, mask);
    Bitmap result = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
    Canvas canvas = new Canvas(result);
    canvas.drawBitmap(tile, null, new Rect(0, 0, w, h), new Paint(Paint.FILTER_BITMAP_FLAG));
    tile.recycle();
    Bitmap foreground = Detail.scene(src, sharp);
    int[] row = new int[w], alpha = new int[w], bg = new int[w];
    int[] sums = new int[(w + 1) * (h + 1)];
    for (int y = 0; y < h; y++) {
      foreground.getPixels(row, 0, w, 0, y, w, 1);
      int sum = 0;
      for (int x = 0; x < w; x++) {
        sum += luma(row[x]);
        sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + sum;
      }
    }
    int radius = Math.max(5, Math.max(w, h) / 86);
    for (int y = 0; y < h; y++) {
      foreground.getPixels(row, 0, w, 0, y, w, 1);
      mask.getPixels(alpha, 0, w, 0, y, w, 1);
      result.getPixels(bg, 0, w, 0, y, w, 1);
      for (int x = 0; x < w; x++) {
        int a = Color.alpha(alpha[x]), p = row[x], q = bg[x];
        int lum = luma(p), delta = 0;
        if (a != 0 && sharp) {
          int fine = lum - mean(sums, w + 1, h, x, y, 2);
          int broad = lum - mean(sums, w + 1, h, x, y, radius);
          delta =
              Math.round(10f * fine / (16 + Math.abs(fine)) + 14f * broad / (37 + Math.abs(broad)));
          delta = Math.min(
              delta, (255 - Math.max(Color.red(p), Math.max(Color.green(p), Color.blue(p)))) / 2);
          delta =
              Math.max(delta, -Math.min(Color.red(p), Math.min(Color.green(p), Color.blue(p))) / 2);
        }
        row[x] = Color.argb(Color.alpha(p),
            ((Color.red(p) + delta) * a + Color.red(q) * (255 - a) + 127) / 255,
            ((Color.green(p) + delta) * a + Color.green(q) * (255 - a) + 127) / 255,
            ((Color.blue(p) + delta) * a + Color.blue(q) * (255 - a) + 127) / 255);
      }
      result.setPixels(row, 0, w, 0, y, w, 1);
    }
    foreground.recycle();
    return result;
  }
}
