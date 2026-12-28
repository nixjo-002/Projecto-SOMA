package site.bancasoma.photolab;

import android.graphics.*;

final class Finish {
  // Reweight uncertain mask edges using colors sampled on both sides of the contour.
  static float edge(int[] colors, java.nio.FloatBuffer mask, int i, int n) {
    float a = mask.get(i);
    if (a > .9f)
      return 1;
    if (a < .15f)
      return 0;
    int x = i % n, y = i / n, c = colors[i];
    float sum = 0, weight = 0;
    for (int j = Math.max(0, y - 2); j <= Math.min(n - 1, y + 2); j++) {
      for (int k = Math.max(0, x - 2); k <= Math.min(n - 1, x + 2); k++) {
        int index = j * n + k, p = colors[index];
        int r = Color.red(p) - Color.red(c), g = Color.green(p) - Color.green(c),
            b = Color.blue(p) - Color.blue(c);
        float w = 1f / (1 + (r * r + g * g + b * b) / 1800f);
        sum += mask.get(index) * w;
        weight += w;
      }
    }
    float t = Math.max(0, Math.min(1, (sum / weight - .28f) / .56f));
    return t * t * (3 - 2 * t);
  }

  // Measure the scene or cutout separately. Keep black, white and alpha unchanged.
  static Bitmap light(Bitmap src) {
    int w = src.getWidth(), h = src.getHeight();
    Bitmap result = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
    int[] row = new int[w];
    long total = 0;
    int count = 0;
    for (int y = 0; y < h; y += 8) {
      src.getPixels(row, 0, w, 0, y, w, 1);
      for (int x = 0; x < w; x += 8) {
        int p = row[x];
        if (Color.alpha(p) < 128)
          continue;
        total += (54 * Color.red(p) + 183 * Color.green(p) + 19 * Color.blue(p)) >> 8;
        count++;
      }
    }
    float mean = count == 0 ? 128 : total / (float) count;
    float amount = Math.max(-.08f, Math.min(.37f, (149 - mean) / 220));
    int[] curve = new int[256];
    for (int i = 0; i < 256; i++) {
      float t = i / 255f;
      curve[i] = Math.round(i + 255 * t * (1 - t) * (amount + .17f * (2 * t - 1)));
    }
    for (int y = 0; y < h; y++) {
      src.getPixels(row, 0, w, 0, y, w, 1);
      for (int x = 0; x < w; x++) {
        int p = row[x];
        row[x] = Color.argb(
            Color.alpha(p), curve[Color.red(p)], curve[Color.green(p)], curve[Color.blue(p)]);
      }
      result.setPixels(row, 0, w, 0, y, w, 1);
    }
    return result;
  }

  static void backdrop(Canvas canvas, int color) {
    int w = canvas.getWidth(), h = canvas.getHeight();
    boolean dark = Color.green(color) < 90;
    Paint p = new Paint(Paint.DITHER_FLAG);
    canvas.drawColor(color);
    p.setShader(new RadialGradient(w * .26f, h * .14f, Math.max(w, h) * 1.05f,
        new int[] {dark ? 0x38d5efe7 : 0xbbffffff, 0x00ffffff, dark ? 0x99030908 : 0x38563516},
        new float[] {0, .58f, 1}, Shader.TileMode.CLAMP));
    canvas.drawRect(0, 0, w, h, p);
  }
}
