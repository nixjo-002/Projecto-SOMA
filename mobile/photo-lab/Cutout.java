package site.bancasoma.photolab;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import android.content.Context;
import android.graphics.*;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.FloatBuffer;

final class Cutout implements AutoCloseable {
  private static final int N = 320, SIZE = N * N;
  private final OrtEnvironment env = OrtEnvironment.getEnvironment();
  private final OrtSession session;
  private final String inputName;
  private final String outputName;
  private final float[] rgb = new float[3 * SIZE];
  private final int[] pixels = new int[SIZE];
  float coverage;
  private final Rect subject = new Rect();

  Cutout(Context context) throws Exception {
    try (InputStream in = context.getAssets().open("u2netp.onnx");
        ByteArrayOutputStream model = new ByteArrayOutputStream();
        OrtSession.SessionOptions config = new OrtSession.SessionOptions()) {
      byte[] buf = new byte[32768];
      int n;
      while ((n = in.read(buf)) != -1) model.write(buf, 0, n);
      config.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.BASIC_OPT);
      config.setIntraOpNumThreads(2);
      config.setInterOpNumThreads(1);
      config.setCPUArenaAllocator(false);
      config.setMemoryPatternOptimization(false);
      session = env.createSession(model.toByteArray(), config);
      inputName = session.getInputNames().iterator().next();
      outputName = session.getOutputNames().iterator().next();
    }
  }

  static Bitmap decode(ImageDecoder.Source source) throws Exception {
    return ImageDecoder.decodeBitmap(source, (decoder, info, src) -> {
      int w = info.getSize().getWidth(), h = info.getSize().getHeight();
      double factor = Math.min(1, 1440.0 / Math.max(w, h));
      decoder.setTargetSize(Math.max(1, (int) (w * factor)), Math.max(1, (int) (h * factor)));
      decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
      decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB));
    });
  }

  Bitmap isolate(Bitmap src) throws Exception {
    Bitmap small = Bitmap.createScaledBitmap(src, N, N, true);
    small.getPixels(pixels, 0, N, 0, 0, N, N);
    if (small != src)
      small.recycle();
    int peak = 1;
    for (int p : pixels)
      peak = Math.max(peak, Math.max(Color.red(p), Math.max(Color.green(p), Color.blue(p))));
    for (int i = 0; i < SIZE; i++) {
      rgb[i] = (Color.red(pixels[i]) / (float) peak - .485f) / .229f;
      rgb[SIZE + i] = (Color.green(pixels[i]) / (float) peak - .456f) / .224f;
      rgb[2 * SIZE + i] = (Color.blue(pixels[i]) / (float) peak - .406f) / .225f;
    }
    try (
        OnnxTensor t = OnnxTensor.createTensor(env, FloatBuffer.wrap(rgb), new long[] {1, 3, N, N});
        OrtSession.Result result = session.run(java.util.Collections.singletonMap(inputName, t),
            java.util.Collections.singleton(outputName))) {
      FloatBuffer mask = ((OnnxTensor) result.get(0)).getFloatBuffer();
      int visible = 0;
      subject.setEmpty();
      for (int i = 0; i < SIZE; i++) {
        float a = Math.max(0, Math.min(1, (mask.get(i) - .08f) / .84f));
        if (a > .5f) {
          visible++;
          subject.union(i % N, i / N, i % N + 1, i / N + 1);
        }
        pixels[i] = Math.round(a * 255) << 24;
      }
      coverage = visible / (float) SIZE;
    }
    Bitmap matte = Bitmap.createBitmap(pixels, N, N, Bitmap.Config.ARGB_8888);
    Bitmap output = src.copy(Bitmap.Config.ARGB_8888, true);
    output.setHasAlpha(true);
    Canvas canvas = new Canvas(output);
    Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG);
    paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));
    canvas.drawBitmap(matte, null, new Rect(0, 0, src.getWidth(), src.getHeight()), paint);
    matte.recycle();
    return output;
  }

  Bitmap compose(Bitmap cut, int background) {
    if (background == 0)
      return cut;
    int w = cut.getWidth(), h = cut.getHeight();
    Bitmap result = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
    Canvas c = new Canvas(result);
    c.drawColor(background);
    Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    float radius = Math.min(w, h) * .024f;
    p.setShadowLayer(radius, 0, radius * .55f, 0x46000000);
    // Move the full layer so that soft edges outside the mask remain visible.
    if (!subject.isEmpty()) {
      float zoom = Math.min(1.65f, .86f * N / Math.max(subject.width(), subject.height()));
      c.translate(w * .5f, h * .5f);
      c.scale(zoom, zoom);
      c.translate(-subject.exactCenterX() * w / N, -subject.exactCenterY() * h / N);
    }
    c.drawBitmap(cut, 0, 0, p);
    return result;
  }

  public void close() throws Exception {
    session.close();
  }
}
