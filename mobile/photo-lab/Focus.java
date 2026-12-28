package site.bancasoma.photolab;

import android.graphics.*;

final class Focus {
  enum Frame {
    FULL("Completa", 0, 0),
    CATALOG("Catálogo · 1:1", 1, 1),
    POST("Publicación · 4:5", 4, 5),
    STORY("Estado · 9:16", 9, 16);
    final String label;
    final int x, y;
    Frame(String label, int x, int y) {
      this.label = label;
      this.x = x;
      this.y = y;
    }
    Rect bounds(int w, int h, Rect subject) {
      if (this == FULL)
        return new Rect(0, 0, w, h);
      if (subject.isEmpty())
        return null;
      int units = Math.min(w / x, h / y), width = units * x, height = units * y;
      int margin = Math.min(w, h) / 40;
      Rect safe = new Rect(subject);
      safe.inset(-margin, -margin);
      safe.intersect(0, 0, w, h);
      if (width < safe.width() || height < safe.height())
        return null;
      int left = Math.max(0, Math.min(w - width, safe.centerX() - width / 2));
      int top = Math.max(0, Math.min(h - height, safe.centerY() - height / 2));
      return new Rect(left, top, left + width, top + height);
    }
  }
  enum Look {
    NATURAL("Natural", .5f, .55f, .05f),
    PRO("Profesional", 1f, 1f, .15f),
    EDITORIAL("Editorial", 1.12f, 1.26f, .27f);
    final String label;
    final float clarity, depth, light;
    Look(String label, float clarity, float depth, float light) {
      this.label = label;
      this.clarity = clarity;
      this.depth = depth;
      this.light = light;
    }
  }
  private static int limit(int n) {
    return Math.max(0, Math.min(n, 255));
  }
  private static int luma(int p) {
    return (54 * Color.red(p) + 183 * Color.green(p) + 19 * Color.blue(p)) >> 8;
  }

  // Coarse, normalized blur. Exclude the subject from every background sample
  // so that bright icing cannot bleed into the wall around it.
  private static Bitmap background(Bitmap src, Bitmap mask, Border border) {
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
        if (border.protect(x, y) || Color.alpha(alpha[x]) > 20 || Color.alpha(p) < 240)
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
    return render(src, mask, sharp, Look.PRO);
  }

  static Bitmap render(Bitmap src, Bitmap mask, boolean sharp, Look look) {
    int w = src.getWidth(), h = src.getHeight();
    Border border = new Border(src);
    Bitmap tile = background(src, mask, border);
    Bitmap result = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
    Canvas canvas = new Canvas(result);
    canvas.drawBitmap(tile, null, new Rect(0, 0, w, h), new Paint(Paint.FILTER_BITMAP_FLAG));
    tile.recycle();
    Bitmap foreground = Detail.scene(src, sharp);
    int[] row = new int[w], alpha = new int[w], bg = new int[w];
    int[] original = new int[w];
    int[] sums = sharp ? new int[(w + 1) * (h + 1)] : null;
    int left = w, right = 0, top = h, bottom = 0;
    for (int y = 0; y < h; y++) {
      foreground.getPixels(row, 0, w, 0, y, w, 1);
      mask.getPixels(alpha, 0, w, 0, y, w, 1);
      int sum = 0;
      for (int x = 0; x < w; x++) {
        if (Color.alpha(alpha[x]) > 127) {
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = y;
        }
        if (!sharp)
          continue;
        sum += luma(row[x]);
        sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + sum;
      }
    }
    float span = Math.max(1, right - left), height = Math.max(1, bottom - top);
    int radius = Math.max(5, Math.max(w, h) / 86);
    for (int y = 0; y < h; y++) {
      foreground.getPixels(row, 0, w, 0, y, w, 1);
      mask.getPixels(alpha, 0, w, 0, y, w, 1);
      result.getPixels(bg, 0, w, 0, y, w, 1);
      src.getPixels(original, 0, w, 0, y, w, 1);
      float down = Math.max(0, Math.min(1, (y - top) / height));
      float blur = Math.min(1, look.depth * (1 - .32f * down * down));
      for (int x = 0; x < w; x++) {
        if (border.protect(x, y)) {
          row[x] = original[x];
          continue;
        }
        int a = Color.alpha(alpha[x]), p = row[x], q = bg[x];
        int lum = luma(p), delta = 0;
        if (a != 0 && sharp) {
          int fine = lum - mean(sums, w + 1, h, x, y, 2);
          int broad = lum - mean(sums, w + 1, h, x, y, radius);
          delta =
              Math.round(10f * fine / (16 + Math.abs(fine)) + 14f * broad / (37 + Math.abs(broad)));
        }
        // Diffuse side light. Preserve highlights and deep shadows.
        float across = Math.max(0, Math.min(1, (x - left) / span));
        float light = (.8f - across - .22f * down) * look.light;
        delta = Math.round(delta * look.clarity + light * lum * (255 - lum) / 255f);
        delta = Math.min(
            delta, (255 - Math.max(Color.red(p), Math.max(Color.green(p), Color.blue(p)))) / 2);
        delta =
            Math.max(delta, -Math.min(Color.red(p), Math.min(Color.green(p), Color.blue(p))) / 2);
        int o = original[x];
        float subject = a / 255f;
        float defocus = blur * (1 - subject);
        float detail = subject * (look == Look.NATURAL ? .68f : 1f);
        float base = 1 - detail - defocus;
        float shade = look == Look.EDITORIAL ? .79f : 1f;
        float offset = detail * delta;
        row[x] = Color.argb(Color.alpha(o),
            limit(Math.round(Color.red(p) * detail + Color.red(q) * defocus * shade
                + Color.red(o) * base + offset)),
            limit(Math.round(Color.green(p) * detail + Color.green(q) * defocus * shade
                + Color.green(o) * base + offset)),
            limit(Math.round(Color.blue(p) * detail + Color.blue(q) * defocus * shade
                + Color.blue(o) * base + offset)));
      }
      result.setPixels(row, 0, w, 0, y, w, 1);
    }
    foreground.recycle();
    return result;
  }

  // Blend only once for export. The interactive view uses GPU opacity.
  static Bitmap mix(Bitmap src, Bitmap effect, int strength, Rect crop) {
    Bitmap result = Bitmap.createBitmap(crop.width(), crop.height(), Bitmap.Config.ARGB_8888);
    int w = crop.width();
    int[] a = new int[w], b = new int[w];
    for (int y = 0; y < crop.height(); y++) {
      src.getPixels(a, 0, w, crop.left, y + crop.top, w, 1);
      effect.getPixels(b, 0, w, crop.left, y + crop.top, w, 1);
      for (int x = 0; x < w; x++) {
        int p = a[x], q = b[x], inv = 100 - strength;
        a[x] = Color.argb(Color.alpha(p), (Color.red(p) * inv + Color.red(q) * strength + 50) / 100,
            (Color.green(p) * inv + Color.green(q) * strength + 50) / 100,
            (Color.blue(p) * inv + Color.blue(q) * strength + 50) / 100);
      }
      result.setPixels(a, 0, w, 0, y, w, 1);
    }
    return result;
  }
}
