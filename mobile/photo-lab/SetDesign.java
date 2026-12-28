package site.bancasoma.photolab;

import android.graphics.*;

enum SetDesign {
  MORNING("Mañana"),
  PEARL("Perla"),
  CLAY("Arcilla"),
  WOOD("Madera"),
  MARBLE("Mármol");

  final String title;
  SetDesign(String title) {
    this.title = title;
  }
  private static final Shader.TileMode CLAMP = Shader.TileMode.CLAMP;
  private static Paint fill(Shader shader) {
    Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.DITHER_FLAG);
    p.setShader(shader);
    return p;
  }
  private static Paint ramp(float x, float y, float u, float v, int... colors) {
    return fill(new LinearGradient(x, y, u, v, colors, null, CLAMP));
  }

  private static void glow(Canvas c, float x, float y, float rx, float ry, int tint) {
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    c.drawCircle(0, 0, 1,
        fill(new RadialGradient(0, 0, 1,
            new int[] {tint, (tint & 0xffffff) | ((int) (Color.alpha(tint) * .51f) << 24),
                tint & 0xffffff},
            new float[] {0, .52f, 1}, CLAMP)));
    c.restore();
  }

  private static void window(Canvas c) {
    c.drawRect(0, 0, 1000, 1000,
        fill(new LinearGradient(0, 0, 930, 650,
            new int[] {0x6954260b, 0x58552c10, 0x00ffffff, 0x00ffffff, 0x54401a0a, 0x00ffffff,
                0x00ffffff, 0x554b210d, 0x6548210c},
            new float[] {0, .1f, .17f, .38f, .435f, .49f, .78f, .87f, 1}, CLAMP)));
  }

  private static void morning(Canvas c) {
    c.drawRect(0, 0, 1000, 1000, ramp(240, 0, 640, 1000, 0xffcd8152, 0xffffd6a0, 0xfff7ddbf));
    glow(c, 220, 540, 800, 620, 0xaffff8d9);
    c.drawRect(0, 625, 1000, 1000, ramp(30, 630, 250, 1020, 0xfffae5c7, 0xfff0c398, 0xffcd9166));
    window(c);
    glow(c, 512, 655, 600, 112, 0x5ff5cca4);
  }

  private static void pearl(Canvas c) {
    c.drawRect(0, 0, 1000, 1000, ramp(0, 0, 970, 830, 0xff9182a8, 0xffe1cadd, 0xffc291a1));
    glow(c, 485, 410, 670, 605, 0xfffff9f6);
    glow(c, 140, 735, 570, 430, 0xbaffc8b1);
    glow(c, 644, 935, 480, 110, 0x80311d38);
    Paint side = ramp(48, 0, 952, 0, 0xffb28994, 0xfffff7ed, 0xffefdad8, 0xffbc909a, 0xff845f77);
    c.drawOval(48, 774, 952, 973, side);
    c.drawRect(48, 774, 952, 874, side);
    Paint edge = new Paint(Paint.ANTI_ALIAS_FLAG);
    edge.setColor(0xfffff9f2);
    c.drawOval(48, 672, 952, 877, edge);
    c.drawOval(50, 673, 950, 873, ramp(100, 710, 844, 916, 0xfffffefa, 0xfff9e7e1, 0xffbd95a4));
  }

  private static void clay(Canvas c) {
    c.drawRect(0, 0, 1000, 1000, ramp(0, 0, 1000, 600, 0xfff8c09d, 0xffd37a54, 0xff974431));
    c.drawRoundRect(
        114, 65, 886, 1190, 386, 386, ramp(160, 316, 796, 637, 0xff793422, 0xffb15c40, 0xffe9996c));
    glow(c, 730, 580, 580, 650, 0x60ffc582);
    c.drawRect(0, 700, 1000, 1000, ramp(240, 700, 300, 1000, 0xffd6af87, 0xfffbe0bd, 0xffe8bd93));
    glow(c, 60, 771, 610, 128, 0x77fff6e0);
  }

  private static void grain(Canvas c, int strength) {
    int[] pixels = new int[128 * 128];
    java.util.Random random = new java.util.Random(57);
    for (int i = 0; i < pixels.length; i++) {
      int amount = random.nextInt(strength * 2 + 1) - strength;
      pixels[i] = (Math.abs(amount) << 24) | (amount > 0 ? 0xffffff : 0);
    }
    Bitmap tile = Bitmap.createBitmap(pixels, 128, 128, Bitmap.Config.ARGB_8888);
    c.drawRect(0, 0, 1000, 1000,
        fill(new BitmapShader(tile, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT)));
    tile.recycle();
  }

  // Anchor the contact shadow at the last substantial row, ignoring scattered crumbs.
  private static PointF contact(Rect box, int[] alpha, int grid) {
    int widest = 0;
    float center = box.exactCenterX();
    int last = box.bottom;
    for (int y = box.top; y < box.bottom; y++) {
      int sum = 0, count = 0;
      for (int x = box.left; x < box.right; x++) {
        if (Color.alpha(alpha[y * grid + x]) > 127) {
          count++;
          sum += x;
        }
      }
      widest = Math.max(widest, count);
      if (count > 0 && count >= widest * .29f) {
        center = sum / (float) count + .5f;
        last = y + 1;
      }
    }
    return new PointF(center, Math.max(last, box.bottom - box.height() * .10f));
  }

  private void scene(Canvas c, android.content.res.AssetManager assets) {
    try (java.io.InputStream in = assets.open(this == WOOD ? "wood.webp" : "marble.webp")) {
      Bitmap bg = BitmapFactory.decodeStream(in);
      c.drawBitmap(bg, null, new Rect(0, 0, 1000, 1000), new Paint(Paint.FILTER_BITMAP_FLAG));
      bg.recycle();
    } catch (java.io.IOException e) {
      throw new IllegalStateException(e);
    }
  }

  // Project the actual silhouette away from the window. Render at quarter resolution
  // so even a large soft penumbra only needs a small temporary mask.
  private static void cast(Canvas c, Bitmap subject, RectF dst, float floor) {
    Bitmap projection = Bitmap.createBitmap(250, 250, Bitmap.Config.ARGB_8888);
    Canvas shadow = new Canvas(projection);
    shadow.scale(.25f, .25f);
    shadow.translate(0, floor);
    shadow.concat(matrix(.52f, .12f));
    shadow.translate(0, -floor);
    shadow.drawBitmap(subject, null, dst, new Paint(Paint.FILTER_BITMAP_FLAG));
    Paint blur = new Paint(Paint.FILTER_BITMAP_FLAG);
    blur.setMaskFilter(new BlurMaskFilter(9, BlurMaskFilter.Blur.NORMAL));
    int[] offset = new int[2];
    Bitmap soft = projection.extractAlpha(blur, offset);
    projection.recycle();
    Paint tint = new Paint(Paint.FILTER_BITMAP_FLAG);
    tint.setColor(0x46311b14);
    c.drawBitmap(soft, null,
        new Rect(offset[0] * 4, offset[1] * 4, (offset[0] + soft.getWidth()) * 4,
            (offset[1] + soft.getHeight()) * 4),
        tint);
    soft.recycle();
  }

  private static Matrix matrix(float skew, float squeeze) {
    Matrix m = new Matrix();
    m.setValues(new float[] {1, -skew, 0, 0, squeeze, 0, 0, 0, 1});
    return m;
  }

  private static void reflection(Canvas c, Bitmap product, RectF dest, float floor) {
    // Confine the mirrored layer to a shallow strip of polished stone.
    c.saveLayer(0, floor, 1000, floor + 156, null);
    c.clipRect(0, floor, 1000, floor + 156);
    c.save();
    c.translate(0, floor);
    c.scale(1, -.83f);
    c.translate(0, -floor);
    c.drawBitmap(product, null, dest, new Paint(Paint.FILTER_BITMAP_FLAG));
    c.restore();
    Paint fade = ramp(0, floor, 0, floor + 156, 0x33ffffff, 0x0bffffff, 0x00ffffff);
    fade.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));
    c.drawRect(0, floor, 1000, floor + 156, fade);
    c.restore();
  }

  float zoom(Rect mask, int grid, Bitmap product) {
    float width =
        mask.isEmpty() ? product.getWidth() : mask.width() * product.getWidth() / (float) grid;
    float height =
        mask.isEmpty() ? product.getHeight() : mask.height() * product.getHeight() / (float) grid;
    boolean real = this == WOOD || this == MARBLE;
    return Math.min((real ? 755 : 800) / width, (real ? 590 : 650) / height);
  }

  Bitmap render(
      Bitmap product, Rect mask, int grid, int[] alpha, android.content.res.AssetManager assets) {
    int size = Math.min(2560, Math.max(product.getWidth(), product.getHeight()));
    Bitmap out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
    Canvas c = new Canvas(out);
    c.scale(size / 1000f, size / 1000f);
    boolean real = this == WOOD || this == MARBLE;
    if (real)
      scene(c, assets);
    else if (this == MORNING)
      morning(c);
    else if (this == PEARL)
      pearl(c);
    else
      clay(c);
    if (!real)
      grain(c, this == PEARL ? 5 : 12);

    RectF box = mask.isEmpty() ? new RectF(0, 0, grid, grid) : new RectF(mask);
    float sx = product.getWidth() / (float) grid, sy = product.getHeight() / (float) grid;
    float zoom = zoom(mask, grid, product);
    float width = box.width() * sx * zoom, height = box.height() * sy * zoom;
    float bottom = real ? 790 : this == PEARL ? 769 : Math.min(817, 522 + height * .5f);
    PointF point =
        mask.isEmpty() ? new PointF(box.centerX(), box.bottom) : contact(mask, alpha, grid);
    float cx = 500 + (point.x - box.centerX()) * sx * zoom;
    float cy = bottom - (box.bottom - point.y) * sy * zoom;
    float foot = width * (this == PEARL ? .42f : .47f);
    RectF dest = new RectF(0, 0, product.getWidth() * zoom, product.getHeight() * zoom);
    dest.offset(500 - box.centerX() * sx * zoom, bottom - box.bottom * sy * zoom);
    if (real) {
      if (this == MARBLE)
        reflection(c, product, dest, bottom);
      cast(c, product, dest, cy);
      glow(c, cx + foot * .14f, cy - 2, foot * 1.22f, Math.max(26, foot * .172f), 0x7131190d);
      glow(c, cx, cy - 2, foot * .89f, Math.max(9, foot * .071f), 0xa0220f08);
    } else {
      glow(c, cx + foot * .22f, cy - 6, foot * 1.47f, Math.max(26, foot * .21f), 0x61321410);
      glow(c, cx, cy - 3, foot, Math.max(10, foot * .082f), 0x8c301718);
    }
    c.drawBitmap(product, null, dest, new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG));
    return out;
  }
}
