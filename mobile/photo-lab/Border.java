package site.bancasoma.photolab;

import android.graphics.*;
import java.util.Arrays;

// Detect a four-sided white mat and a round badge crossing its upper corner.
final class Border {
  final Rect inside;
  private int cx, cy, r;
  private static boolean white(int p) {
    return Color.alpha(p) == 255 && Color.red(p) > 244 && Color.green(p) > 244
        && Color.blue(p) > 244;
  }
  private static int inset(Bitmap src, int side) {
    boolean horizontal = side % 2 == 0;
    int n = horizontal ? src.getWidth() : src.getHeight();
    int span = horizontal ? src.getHeight() : src.getWidth();
    int[] distance = new int[9];
    for (int k = 0; k < distance.length; k++) {
      int at = span * (40 + k * 3) / 100;
      for (int j = 0; j <= n / 7; j++) {
        int t = side < 2 ? j : n - 1 - j;
        if (!white(src.getPixel(horizontal ? t : at, horizontal ? at : t)))
          break;
        distance[k]++;
      }
    }
    Arrays.sort(distance);
    return distance[4];
  }
  Border(Bitmap src) {
    int w = src.getWidth(), h = src.getHeight();
    inside = new Rect(0, 0, w, h);
    if (w < 100 || h < 100 || !white(src.getPixel(0, 0)) || !white(src.getPixel(w - 1, h - 1)))
      return;
    int l = inset(src, 0), t = inset(src, 1), right = inset(src, 2), bottom = inset(src, 3);
    if (Math.min(Math.min(l, right), Math.min(t, bottom)) < 5 || Math.max(l, right) > w / 7
        || Math.max(t, bottom) > h / 7)
      return;
    inside.set(l, t, w - right, h - bottom);
    int start = w, end = 0, first = h, last = 0;
    int[] row = new int[w];
    for (int y = 0; y < t - 4; y += 2) {
      src.getPixels(row, 0, w, 0, y, w, 1);
      for (int x = 0; x < w; x += 2)
        if (!white(row[x])) {
          start = Math.min(start, x);
          end = Math.max(end, x);
          first = Math.min(y, first);
        }
    }
    boolean left = end < w * .43f;
    if (end - start < w * .05f || (!left && start < w * .57f))
      return;
    int width = (left ? l : right) - 4;
    for (int y = 0; y < h * .4f; y += 2) {
      src.getPixels(row, 0, width, left ? 0 : w - width, y, width, 1);
      for (int x = 0; x < width; x += 2)
        if (!white(row[x]))
          last = y;
    }
    if (last < t + 8 || first >= t)
      return;
    cx = (start + end) / 2;
    // The arc intersects the inner edge of the top margin.
    float dx = (end - start) / 2f, dy = t - first;
    r = Math.min(Math.min(w, h) / 5, Math.round((dx * dx + dy * dy) / (2 * dy)));
    cy = first + r;
    r += Math.max(5, r / 16);
  }
  boolean protect(int x, int y) {
    return !inside.contains(x, y) || (r > 0 && (x - cx) * (x - cx) + (y - cy) * (y - cy) < r * r);
  }
}
