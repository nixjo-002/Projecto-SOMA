package site.bancasoma.photolab;

import android.content.*;
import android.graphics.*;
import android.text.*;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.util.*;

final class Signature {
  final String id;
  String name = "", color = "#27503E";
  boolean bottom, solo, dark;
  Bitmap logo;
  Signature() {
    id = UUID.randomUUID().toString();
  }
  Signature(SharedPreferences prefs, String id) {
    this.id = id;
    name = prefs.getString(id + ".name", "");
    color = prefs.getString(id + ".accent", color);
    bottom = prefs.getBoolean(id + ".bottom", false);
    solo = prefs.getBoolean(id + ".solo", false);
    dark = prefs.getBoolean(id + ".dark", false);
    String data = prefs.getString(id + ".logo", null);
    if (data != null) {
      byte[] bytes = Base64.decode(data, Base64.NO_WRAP);
      logo = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
    }
  }
  void save(SharedPreferences prefs) {
    SharedPreferences.Editor e = prefs.edit()
                                     .putString(id + ".name", name)
                                     .putString(id + ".accent", color)
                                     .putBoolean(id + ".bottom", bottom)
                                     .putBoolean(id + ".solo", solo)
                                     .putBoolean(id + ".dark", dark);
    if (logo == null)
      e.remove(id + ".logo");
    else {
      ByteArrayOutputStream os = new ByteArrayOutputStream();
      logo.compress(Bitmap.CompressFormat.PNG, 100, os);
      e.putString(id + ".logo", Base64.encodeToString(os.toByteArray(), Base64.NO_WRAP));
    }
    e.apply();
  }
  void remove(SharedPreferences prefs) {
    SharedPreferences.Editor editor = prefs.edit();
    for (String k : prefs.getAll().keySet())
      if (k.startsWith(id + "."))
        editor.remove(k);
    editor.apply();
  }
  static List<String> ids(SharedPreferences prefs) {
    List<String> keys = new ArrayList<>();
    for (String key : prefs.getAll().keySet())
      if (key.endsWith(".name"))
        keys.add(key.substring(0, key.length() - 5));
    keys.sort(
        Comparator.comparing(k -> prefs.getString(k + ".name", ""), String.CASE_INSENSITIVE_ORDER));
    return keys;
  }
  static Bitmap decode(ImageDecoder.Source input) throws java.io.IOException {
    return ImageDecoder.decodeBitmap(input, (decoder, info, src) -> {
      int w = info.getSize().getWidth(), h = info.getSize().getHeight();
      float scale = Math.min(1, 384f / Math.max(w, h));
      decoder.setTargetSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
      decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
      decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB));
    });
  }
  void draw(Bitmap square) {
    Canvas c = new Canvas(square);
    c.scale(square.getWidth() / 1000f, square.getHeight() / 1000f);
    paint(c);
  }
  void paint(Canvas c) {
    float x = 55, y = bottom ? 911 : 84;
    boolean only = logo != null && solo;
    int accent = Color.parseColor(color);
    Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    int paper = dark ? 0xff181d1a : 0xfffffdf7;
    // Fade at the edge for legibility without covering the product.
    p.setShader(new LinearGradient(0, bottom ? 1000 : 0, 0, bottom ? 834 : 166,
        (paper & 0xffffff) | 0xe6000000, paper & 0xffffff, Shader.TileMode.CLAMP));
    c.drawRect(0, bottom ? 834 : 0, 1000, bottom ? 1000 : 166, p);
    p.setShader(null);
    if (logo != null) {
      float ratio = Math.min((only ? 315f : 112f) / logo.getWidth(), 91f / logo.getHeight());
      float w = logo.getWidth() * ratio, h = logo.getHeight() * ratio;
      c.drawBitmap(logo, null, new RectF(x, y - h / 2, x + w, y + h / 2), p);
      x += w + 22;
    }
    if (!only && !name.isEmpty()) {
      TextPaint type = new TextPaint(Paint.ANTI_ALIAS_FLAG);
      type.setTextSize(43);
      type.setTypeface(Typeface.create("serif", Typeface.BOLD));
      type.setColor(dark ? 0xfffffdf4 : 0xff16241e);
      String line = TextUtils.ellipsize(name, type, 900 - x, TextUtils.TruncateAt.END).toString();
      type.setShadowLayer(9, 0, 0, paper);
      c.drawText(line, x, y + 10, type);
      p.setColor(accent);
      c.drawRoundRect(x, y + 25, x + 93, y + 32, 3, 3, p);
    }
  }
}
