package site.bancasoma.photolab;

import android.app.Instrumentation;
import android.graphics.*;
import android.os.*;
import java.io.*;

public final class Measurements extends Instrumentation {
  private boolean full, sets;
  public void onCreate(Bundle options) {
    super.onCreate(options);
    full = options != null && "full".equals(options.getString("model"));
    sets = options != null && "sets".equals(options.getString("model"));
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
  private void tap(RetouchView view) {
    for (int action :
        new int[] {android.view.MotionEvent.ACTION_DOWN, android.view.MotionEvent.ACTION_UP}) {
      android.view.MotionEvent e = android.view.MotionEvent.obtain(0, 0, action, 100, 120, 0);
      view.onTouchEvent(e);
      e.recycle();
    }
  }
  // Use a letterboxed photo so the test also exercises screen-to-image coordinates.
  private void checkBrush() {
    Bitmap source = Bitmap.createBitmap(200, 100, Bitmap.Config.ARGB_8888);
    source.eraseColor(Color.RED);
    Bitmap blank = Bitmap.createBitmap(200, 100, Bitmap.Config.ARGB_8888);
    RetouchView view = new RetouchView(getTargetContext());
    view.diameter = 5;
    view.begin(source, blank);
    view.measure(
        android.view.View.MeasureSpec.makeMeasureSpec(200, android.view.View.MeasureSpec.EXACTLY),
        android.view.View.MeasureSpec.makeMeasureSpec(200, android.view.View.MeasureSpec.EXACTLY));
    view.layout(0, 0, 200, 200);
    tap(view);
    Bitmap painted = view.finish(true);
    if (painted.getPixel(100, 70) != Color.RED || painted.getPixel(100, 20) != 0)
      throw new AssertionError("restore");
    view.begin(source, painted);
    view.restore = false;
    tap(view);
    view.undo();
    if (view.finish(true).getPixel(100, 70) != Color.RED)
      throw new AssertionError("undo");
    view.begin(source, painted);
    tap(view);
    if (view.finish(false) != painted)
      throw new AssertionError("cancel");
    view.begin(source, painted);
    tap(view);
    if (view.finish(true).getPixel(100, 70) != 0 || painted.getPixel(100, 70) != Color.RED
        || source.getPixel(100, 70) != Color.RED)
      throw new AssertionError("erase");
  }
  private void checkProfiles() {
    android.content.SharedPreferences prefs =
        getTargetContext().getSharedPreferences("test-brands", 0);
    prefs.edit().clear().apply();
    Signature a = new Signature(), b = new Signature();
    a.name = "Café Jacarandá";
    a.logo = Bitmap.createBitmap(120, 40, Bitmap.Config.ARGB_8888);
    a.logo.eraseColor(Color.RED);
    a.solo = true;
    b.name = "Otra marca";
    b.bottom = true;
    b.dark = true;
    b.color = "#AC9063";
    a.save(prefs);
    b.save(prefs);
    Bitmap frame = Bitmap.createBitmap(1000, 1000, Bitmap.Config.ARGB_8888);
    frame.eraseColor(Color.BLUE);
    Signature copy = new Signature(prefs, a.id);
    copy.draw(frame);
    if (!copy.logo.sameAs(a.logo) || !copy.solo || frame.getPixel(90, 84) != Color.RED
        || frame.getPixel(500, 500) != Color.BLUE || frame.getPixel(90, 910) != Color.BLUE)
      throw new AssertionError("logo");
    a.remove(prefs);
    Signature second = new Signature(prefs, b.id);
    second.draw(frame);
    if (Signature.ids(prefs).size() != 1 || second.logo != null || !second.bottom || !second.dark
        || !second.color.equals(b.color) || frame.getPixel(80, 940) != Color.parseColor(b.color))
      throw new AssertionError("brand");
    second.remove(prefs);
    frame.recycle();
    record("profiles=ok");
  }
  private void checkSets(File dir) throws Exception {
    checkProfiles();
    try (Cutout engine = new Cutout(getTargetContext())) {
      for (String name : new String[] {"food", "perfume", "ceramic"}) {
        Bitmap input = Cutout.decode(ImageDecoder.createSource(new File(dir, name + ".jpg")));
        Bitmap cut = engine.isolate(input);
        Bitmap saved = cut.copy(Bitmap.Config.ARGB_8888, false);
        for (SetDesign style : SetDesign.values()) {
          long start = now();
          Bitmap photo = engine.studio(cut, style);
          record(name + "," + style + "," + (now() - start) + "," + photo.getWidth() + ","
              + engine.preferScene());
          if (!saved.sameAs(cut) || photo.getWidth() != photo.getHeight()
              || Color.alpha(photo.getPixel(0, 0)) != 255)
            throw new AssertionError("studio");
          try (
              OutputStream out = new FileOutputStream(new File(dir, name + "-" + style + ".png"))) {
            if (!photo.compress(Bitmap.CompressFormat.PNG, 100, out))
              throw new IOException();
          }
          if (style == SetDesign.WOOD || style == SetDesign.MARBLE) {
            Signature test = new Signature();
            test.name = name.equals("food") ? "Casa Miel"
                : name.equals("ceramic")    ? "Barro & Café"
                                            : "Atelier Luz";
            test.color = name.equals("food") ? "#EABE79" : "#B47854";
            test.dark = style == SetDesign.WOOD;
            test.bottom = name.equals("ceramic");
            test.draw(photo);
            try (OutputStream out =
                     new FileOutputStream(new File(dir, name + "-" + style + "-brand.png"))) {
              photo.compress(Bitmap.CompressFormat.PNG, 100, out);
            }
          }
          photo.recycle();
        }
        saved.recycle();
        cut.recycle();
        input.recycle();
      }
    }
  }
  public void onStart() {
    File dir = getTargetContext().getFilesDir();
    try {
      if (sets) {
        checkSets(new File(dir, "sets"));
        finish(-1, new Bundle());
        return;
      }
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
      try (Cutout engine =
               new Cutout(getTargetContext(), full ? new File(dir, "full.onnx") : null)) {
        record("init_ms=" + (now() - start) + " base_kib=" + baseline + " model_kib=" + Debug.getPss());
        record("file,pass,decode_ms,cut_ms,compose_ms,pss_kib,coverage,uncertainty,scene");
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
            record(f.getName() + "," + pass + "," + (decoded - start) + "," + (isolated - decoded) + ","
                + (end - isolated) + "," + Debug.getPss() + "," + engine.coverage + ","
                + engine.uncertainty + "," + engine.preferScene());
            if (pass == 0) {
              Bitmap scene = Finish.light(input);
              try (OutputStream out =
                       new FileOutputStream(new File(dir, f.getName() + ".scene.png"))) {
                scene.compress(Bitmap.CompressFormat.PNG, 100, out);
              }
              scene.recycle();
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
      record("sampled_high_kib=" + high.get() + " closed_kib=" + Debug.getPss());
      java.util.concurrent.FutureTask<Void> check =
          new java.util.concurrent.FutureTask<>(this::checkBrush, null);
      runOnMainSync(check);
      check.get();
      record("brush=ok");
      finish(-1, new Bundle());
    } catch (Throwable ex) {
      record("ERROR " + android.util.Log.getStackTraceString(ex));
      finish(0, new Bundle());
    }
  }
}
