package site.bancasoma.photolab;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import android.content.Context;
import android.graphics.*;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.nio.FloatBuffer;

final class Cutout implements AutoCloseable {
  private static final int N = 320, SIZE = N * N;
  private final OrtEnvironment env = OrtEnvironment.getEnvironment();
  private final OrtSession session;
  private final android.content.res.AssetManager assets;
  private final String inputName;
  private final String outputName;
  private final float[] rgb = new float[3 * SIZE];
  private final int[] pixels = new int[SIZE];
  float coverage, uncertainty;
  boolean preferScene() {
    return coverage < .025f || coverage > .94f || uncertainty > .42f;
  }
  private final Rect subject = new Rect();

  Cutout(Context context) throws Exception {
    this(context, null);
  }

  Cutout(Context context, File externalModel) throws Exception {
    assets = context.getAssets();
    try (InputStream in = context.getAssets().open("u2netp.onnx");

        OrtSession.SessionOptions config = new OrtSession.SessionOptions()) {
      config.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.BASIC_OPT);
      config.setIntraOpNumThreads(2);
      config.setInterOpNumThreads(1);
      config.setCPUArenaAllocator(false);
      config.setMemoryPatternOptimization(false);
      session = externalModel == null ? env.createSession(readModel(in), config)
                                      : env.createSession(externalModel.getPath(), config);
      inputName = session.getInputNames().iterator().next();
      outputName = session.getOutputNames().iterator().next();
    }
  }

  private static byte[] readModel(InputStream in) throws Exception {
    ByteArrayOutputStream model = new ByteArrayOutputStream();
    byte[] buf = new byte[32768];
    int n;
    while ((n = in.read(buf)) != -1) model.write(buf, 0, n);
    return model.toByteArray();
  }

  static Bitmap decode(ImageDecoder.Source source) throws Exception {
    return ImageDecoder.decodeBitmap(source, (decoder, info, src) -> {
      int w = info.getSize().getWidth(), h = info.getSize().getHeight();
      double factor = Math.min(1, 2560.0 / Math.max(w, h));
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
    int[] sourceColors = pixels.clone();
    try (
        OnnxTensor t = OnnxTensor.createTensor(env, FloatBuffer.wrap(rgb), new long[] {1, 3, N, N});
        OrtSession.Result result = session.run(java.util.Collections.singletonMap(inputName, t),
            java.util.Collections.singleton(outputName))) {
      FloatBuffer mask = ((OnnxTensor) result.get(0)).getFloatBuffer();
      int visible = 0, uncertain = 0;
      subject.setEmpty();
      for (int i = 0; i < SIZE; i++) {
        float a = Finish.edge(sourceColors, mask, i, N);
        if (mask.get(i) > .2f && mask.get(i) < .8f)
          uncertain++;
        if (a > .5f) {
          visible++;
          subject.union(i % N, i / N, i % N + 1, i / N + 1);
        }
        pixels[i] = Math.round(a * 255) << 24;
      }
      coverage = visible / (float) SIZE;
      uncertainty = uncertain / (float) Math.max(1, visible);
    }
    Bitmap matte = Bitmap.createBitmap(pixels, N, N, Bitmap.Config.ARGB_8888);
    Bitmap output = src.copy(Bitmap.Config.ARGB_8888, true);
    output.setHasAlpha(true);
    Canvas canvas = new Canvas(output);
    Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG);
    paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));
    canvas.drawBitmap(matte, null, new Rect(0, 0, src.getWidth(), src.getHeight()), paint);
    matte.recycle();
    Detail.refine(output, src, sourceColors, pixels, N);
    return output;
  }

  void reframe(Bitmap cut) {
    Bitmap small = Bitmap.createScaledBitmap(cut, N, N, true);
    small.getPixels(pixels, 0, N, 0, 0, N, N);
    if (small != cut)
      small.recycle();
    subject.setEmpty();
    for (int i = 0; i < SIZE; i++)
      if (Color.alpha(pixels[i]) > 127)
        subject.union(i % N, i / N, i % N + 1, i / N + 1);
  }

  Rect subjectPixels(Bitmap photo) {
    int w = photo.getWidth(), h = photo.getHeight();
    return new Rect(subject.left * w / N, subject.top * h / N, (subject.right * w + N - 1) / N,
        (subject.bottom * h + N - 1) / N);
  }

  boolean enlarged(Bitmap cut, SetDesign design) {
    float scale = design.zoom(subject, N, cut);
    return scale * Math.max(cut.getWidth(), cut.getHeight()) / 1000f > 1.3f;
  }
  Bitmap studio(Bitmap cut, SetDesign design) {
    return design.render(cut, subject, N, pixels, assets);
  }

  Bitmap compose(Bitmap cut, int background) {
    if (background == 0)
      return cut;
    int w = cut.getWidth(), h = cut.getHeight();
    Bitmap result = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
    Canvas c = new Canvas(result);
    Finish.backdrop(c, background);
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
    Bitmap adjusted = Finish.light(cut);
    c.drawBitmap(adjusted, 0, 0, p);
    adjusted.recycle();
    return result;
  }

  public void close() throws Exception {
    session.close();
  }
}
