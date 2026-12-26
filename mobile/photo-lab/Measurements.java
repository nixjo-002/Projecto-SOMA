package site.bancasoma.photolab;

import android.app.Instrumentation;
import android.graphics.*;
import android.os.*;
import java.io.*;

public final class Measurements extends Instrumentation {
  private boolean full, sets, gallery;
  public void onCreate(Bundle options) {
    super.onCreate(options);
    full = options != null && "full".equals(options.getString("model"));
    sets = options != null && "sets".equals(options.getString("model"));
    gallery = options != null && "gallery".equals(options.getString("model"));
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
    Bitmap flat = Bitmap.createBitmap(128, 128, Bitmap.Config.ARGB_8888);
    flat.eraseColor(0xff647980);
    if (!Detail.enhance(flat).sameAs(flat))
      throw new AssertionError("Uniform color changed");
    flat.eraseColor(0);
    if (!Detail.enhance(flat).sameAs(flat))
      throw new AssertionError("Transparent background changed");
    flat.eraseColor(0xff808080);
    Bitmap matte = Bitmap.createBitmap(128, 128, Bitmap.Config.ARGB_8888);
    new Canvas(matte).drawRect(36, 36, 92, 92, new Paint());
    Bitmap focused = Focus.render(flat, matte, true);
    if (focused.getWidth() != 128 || focused.getHeight() != 128
        || Color.green(focused.getPixel(64, 64)) <= Color.green(focused.getPixel(3, 3))
        || flat.getPixel(64, 64) != 0xff808080)
      throw new AssertionError("focus");
    Rect whole = new Rect(0, 0, 128, 128);
    if (!Focus.mix(flat, focused, 0, whole).sameAs(flat)
        || !Focus.mix(flat, focused, 100, whole).sameAs(focused))
      throw new AssertionError("blend endpoints");
    Bitmap middle = Focus.mix(flat, focused, 50, new Rect(10, 10, 100, 80));
    if (middle.getWidth() != 90 || middle.getHeight() != 70
        || Color.green(middle.getPixel(54, 54))
            != (128 + Color.green(focused.getPixel(64, 64)) + 1) / 2)
      throw new AssertionError("blend midpoint");
    Rect object = new Rect(25, 12, 90, 99);
    if (!Focus.Frame.POST.bounds(128, 128, object).contains(object)
        || Focus.Frame.STORY.bounds(128, 128, whole) != null)
      throw new AssertionError("framing");
    Bitmap natural = Focus.render(flat, matte, false, Focus.Look.NATURAL);
    Bitmap editorial = Focus.render(flat, matte, false, Focus.Look.EDITORIAL);
    if (natural.sameAs(editorial) || natural.sameAs(focused) || editorial.sameAs(focused))
      throw new AssertionError("looks");
    flat.eraseColor(Color.WHITE);
    Canvas art = new Canvas(flat);
    Paint ink = new Paint();
    art.drawRect(10, 10, 118, 118, ink);
    ink.setColor(Color.RED);
    art.drawCircle(17, 17, 15, ink);
    Bitmap protectedPhoto = Focus.render(flat, matte, true);
    if (protectedPhoto.getPixel(17, 17) != Color.RED
        || protectedPhoto.getPixel(125, 125) != Color.WHITE)
      throw new AssertionError("border");
    record("looks=ok");
    focused.recycle();
    matte.recycle();
    flat.recycle();
    record("focus=ok");
    try (Cutout engine = new Cutout(getTargetContext())) {
      for (String name : new String[] {"large", "food", "perfume", "ceramic"}) {
        Bitmap input = Cutout.decode(ImageDecoder.createSource(new File(dir, name + ".jpg")));
        long t0 = now();
        Bitmap enhanced = Detail.enhance(input);
        record("detail " + name + " " + input.getWidth() + "x" + input.getHeight()
            + " ms=" + (now() - t0));
        if (name.equals("large")) {
          if (input.getHeight() != 2560 || input.sameAs(enhanced))
            throw new AssertionError("detail");
          try (OutputStream out = new FileOutputStream(new File(dir, "large-detail.png"))) {
            enhanced.compress(Bitmap.CompressFormat.PNG, 100, out);
          }
        }
        enhanced.recycle();
        Bitmap raw = engine.isolate(input);
        Bitmap cut = Detail.enhance(raw);
        raw.recycle();
        Bitmap saved = cut.copy(Bitmap.Config.ARGB_8888, false);
        for (SetDesign style : SetDesign.values()) {
          if (name.equals("large") && style != SetDesign.MARBLE)
            continue;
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
      if (gallery) {
        File folder = new File(dir, "gallery");
        File[] pics = folder.listFiles((parent, file) -> file.endsWith(".input"));
        if (pics == null || pics.length == 0)
          throw new IOException("Sin fotos");
        for (File f : pics) {
          Bitmap src = Cutout.decode(ImageDecoder.createSource(f));
          for (String mode : new String[] {"product", "scene"}) {
            Bitmap out = mode.equals("product") ? Detail.enhance(src) : Detail.scene(src, true);
            if (out.getWidth() != src.getWidth() || out.getHeight() != src.getHeight())
              throw new AssertionError();
            try (OutputStream stream =
                     new FileOutputStream(new File(folder, f.getName() + "-" + mode + ".png"))) {
              if (!out.compress(Bitmap.CompressFormat.PNG, 100, stream))
                throw new IOException();
            }
            out.recycle();
          }
          src.recycle();
          record("photo=ok");
        }
        finish(-1, new Bundle());
        return;
      }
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
