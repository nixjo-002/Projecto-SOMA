package site.bancasoma.photolab;

import android.app.Instrumentation;
import android.graphics.*;
import android.os.*;
import java.io.*;

public final class Measurements extends Instrumentation {
  public void onCreate(Bundle options) {
    super.onCreate(options);
    start();
  }
  private static long now() {
    return SystemClock.elapsedRealtime();
  }
  private void record(String row) {
    Bundle b = new Bundle();
    b.putString("stream", row + "\n");
    sendStatus(0, b);
  }
  public void onStart() {
    File dir = getTargetContext().getFilesDir();
    try {
      long baseline = Debug.getPss();
      java.util.concurrent.atomic.AtomicLong high = new java.util.concurrent.atomic.AtomicLong();
      Thread sampler = new Thread(() -> {
        while (!Thread.currentThread().isInterrupted()) {
          high.set(Math.max(high.get(), Debug.getPss()));
          try {
            Thread.sleep(30);
          } catch (InterruptedException e) {
            return;
          }
        }
      });
      sampler.setDaemon(true);
      sampler.start();
      long start = now();
      try (Cutout engine = new Cutout(getTargetContext())) {
        record
        ("init_ms=" + (now() - start) + " base_kib=" + baseline + " model_kib=" + Debug.getPss());
        record
        ("file,pass,decode_ms,cut_ms,compose_ms,pss_kib,coverage");
        File[] files = dir.listFiles((d, name) -> name.endsWith(".jpg"));
        if (files == null || files.length == 0)
          throw new IOException("No hay ejemplos");
        java.util.Arrays.sort(files);
        for (int pass = 0; pass < 3; pass++)
          for (File f : files) {
            start = now();
            Bitmap input = Cutout.decode(ImageDecoder.createSource(f));
            long decoded = now();
            Bitmap cut = engine.isolate(input);
            long isolated = now();
            Bitmap canvas = engine.compose(cut, 0xfff6e7cd);
            long end = now();
            record
            (f.getName() + "," + pass + "," + (decoded - start) + "," + (isolated - decoded) + ","
                + (end - isolated) + "," + Debug.getPss() + "," + engine.coverage);
            if (pass == 0) {
              try (OutputStream out = new FileOutputStream(new File(dir, f.getName() + ".png"))) {
                canvas.compress(Bitmap.CompressFormat.PNG, 100, out);
              }
            }
            canvas.recycle();
            cut.recycle();
            input.recycle();
          }
      }
      sampler.interrupt();
      sampler.join();
      record
      ("sampled_high_kib=" + high.get() + " closed_kib=" + Debug.getPss());
      finish(-1, new Bundle());
    } catch (Throwable ex) {
      record
      ("ERROR " + android.util.Log.getStackTraceString(ex));
      finish(0, new Bundle());
    }
  }
}
