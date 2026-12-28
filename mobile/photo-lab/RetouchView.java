package site.bancasoma.photolab;

import android.content.Context;
import android.graphics.*;
import android.view.MotionEvent;
import android.widget.ImageView;
import java.util.ArrayList;

final class RetouchView extends ImageView {
  private static final class Stroke {
    final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    final Path path = new Path();
    Stroke(float x, float y, float width, Bitmap source, boolean restore) {
      paint.setStrokeWidth(width);
      paint.setStrokeCap(Paint.Cap.ROUND);
      paint.setStrokeJoin(Paint.Join.ROUND);
      paint.setStyle(Paint.Style.STROKE);
      if (restore)
        paint.setShader(new BitmapShader(source, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
      paint.setXfermode(
          new PorterDuffXfermode(restore ? PorterDuff.Mode.SRC : PorterDuff.Mode.CLEAR));
      path.moveTo(x, y);
      path.lineTo(x + .01f, y);
    }
  }

  private final ArrayList<Stroke> strokes = new ArrayList<>();
  private final Paint ghost = new Paint(Paint.FILTER_BITMAP_FLAG);
  private Bitmap source, base, edited;
  private Canvas target;
  private Stroke current;
  boolean restore = true;
  int diameter = 14;

  RetouchView(Context context) {
    super(context);
    ghost.setAlpha(78);
  }

  void begin(Bitmap original, Bitmap cut) {
    edited = cut.copy(Bitmap.Config.ARGB_8888, true);
    source = original;
    base = cut;
    target = new Canvas(edited);
    setImageBitmap(edited);
    setContentDescription("Retocar el recorte con el dedo");
  }

  Bitmap finish(boolean apply) {
    Bitmap result = apply ? edited : base;
    setImageBitmap(result);
    strokes.clear();
    current = null;
    target = null;
    source = base = edited = null;
    setContentDescription("Vista previa del producto");
    invalidate();
    return result;
  }

  void undo() {
    if (!strokes.isEmpty())
      strokes.remove(strokes.size() - 1);
    target.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR);
    target.drawBitmap(base, null, new Rect(0, 0, base.getWidth(), base.getHeight()), null);
    for (Stroke s : strokes) target.drawPath(s.path, s.paint);
    invalidate();
  }

  @Override
  protected void onDraw(Canvas c) {
    if (edited != null) {
      c.save();
      c.concat(getImageMatrix());
      c.drawBitmap(source, null, getDrawable().getBounds(), ghost);
      c.restore();
    }
    super.onDraw(c);
    if (before != null && edited == null && getDrawable() != null)
      drawComparison(c);
  }

  @Override
  public boolean onTouchEvent(MotionEvent event) {
    if (edited == null && before != null && getDrawable() != null) {
      RectF bounds = frame();
      if (bounds.isEmpty()
          || event.getActionMasked() == MotionEvent.ACTION_DOWN
              && !bounds.contains(event.getX(), event.getY()))
        return false;
      split = Math.min(1, Math.max(0, (event.getX() - bounds.left) / bounds.width()));
      invalidate();
      return true;
    }
    if (edited == null)
      return super.onTouchEvent(event);
    int action = event.getActionMasked();
    if (action == MotionEvent.ACTION_CANCEL) {
      if (current != null)
        undo();
      current = null;
      return true;
    }
    if (action != MotionEvent.ACTION_DOWN && action != MotionEvent.ACTION_MOVE
        && action != MotionEvent.ACTION_UP)
      return true;
    RectF frame = new RectF(getDrawable().getBounds());
    getImageMatrix().mapRect(frame);
    if (frame.isEmpty())
      return false;
    float scale = edited.getWidth() / frame.width();
    float x = (event.getX() - frame.left) * scale;
    float y = (event.getY() - frame.top) * scale;
    if (action == MotionEvent.ACTION_DOWN) {
      if (!frame.contains(event.getX(), event.getY()))
        return false;
      current = new Stroke(
          x, y, diameter * getResources().getDisplayMetrics().density * scale, source, restore);
      strokes.add(current);
    }
    if (current != null) {
      current.path.lineTo(x, y);
      // Draw only the new segment while dragging. Keep the path for undo.
      if (action == MotionEvent.ACTION_DOWN)
        target.drawPoint(x, y, current.paint);
      else
        target.drawLine(lastX, lastY, x, y, current.paint);
      lastX = x;
      lastY = y;
      invalidate();
      if (action == MotionEvent.ACTION_UP)
        current = null;
    }
    return true;
  }
  private Bitmap before, effect;
  private Rect crop;
  private float split;
  private int preview = -1;
  private final Paint overlay = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);

  void compare(Bitmap base, Bitmap full, Rect region) {
    before = base;
    effect = full;
    crop = region;
    split = 0;
    preview = -1;
    setContentDescription(base == null ? "Vista previa del producto"
                                       : "Arrastra para comparar. Original a la izquierda.");
    invalidate();
  }

  void strength(int value) {
    split = 0;
    preview = value;
    invalidate();
  }

  private RectF frame() {
    RectF bounds = new RectF(getDrawable().getBounds());
    getImageMatrix().mapRect(bounds);
    return bounds;
  }

  private void drawComparison(Canvas c) {
    RectF box = frame();
    overlay.setAlpha(255);
    if (preview >= 0) {
      c.drawBitmap(before, crop, box, overlay);
      overlay.setAlpha(Math.round(255 * preview / 100f));
      c.drawBitmap(effect, crop, box, overlay);
      return;
    }
    float density = getResources().getDisplayMetrics().density;
    float x = box.left + box.width() * split, y = box.centerY();
    c.save();
    c.clipRect(box.left, box.top, x, box.bottom);
    c.drawBitmap(before, crop, box, overlay);
    c.restore();
    overlay.setColor(Color.WHITE);
    overlay.setStrokeWidth(2 * density);
    c.drawLine(x, box.top, x, box.bottom, overlay);
    float handle = Math.max(box.left + 17 * density, Math.min(box.right - 17 * density, x));
    c.drawCircle(handle, y, 16 * density, overlay);
    overlay.setColor(0xff204827);
    overlay.setTextAlign(Paint.Align.CENTER);
    overlay.setTextSize(18 * density);
    c.drawText("↔", handle, y + 6 * density, overlay);
  }

  private float lastX, lastY;
}
