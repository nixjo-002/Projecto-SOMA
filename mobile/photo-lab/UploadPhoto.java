package site.bancasoma.photolab;

import android.graphics.*;
import java.io.*;

final class UploadPhoto {
  static void write(Bitmap source, File target) throws IOException {
    int limit = 1600;
    while (limit >= 400) {
      float scale = Math.min(1f, limit / (float) Math.max(source.getWidth(), source.getHeight()));
      Bitmap frame = Bitmap.createBitmap(Math.max(1, Math.round(source.getWidth() * scale)),
          Math.max(1, Math.round(source.getHeight() * scale)), Bitmap.Config.ARGB_8888);
      try {
        Canvas canvas = new Canvas(frame);
        canvas.drawColor(Color.WHITE);
        canvas.drawBitmap(source, null, new Rect(0, 0, frame.getWidth(), frame.getHeight()),
            new Paint(Paint.FILTER_BITMAP_FLAG));
        for (int quality : new int[] {95, 90, 85}) {
          try (FileOutputStream out = new FileOutputStream(target)) {
            if (!frame.compress(Bitmap.CompressFormat.JPEG, quality, out))
              throw new IOException();
          }
          if (target.length() > 0 && target.length() <= 675000)
            return;
        }
      } finally {
        frame.recycle();
      }
      limit = limit * 4 / 5;
    }
    throw new IOException();
  }
}
