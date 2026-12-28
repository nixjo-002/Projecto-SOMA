package site.bancasoma.photolab;

import android.content.Context;
import android.graphics.*;
import android.view.*;

final class Inspector extends View {
  private final Bitmap photo;
  private float x, y, previousX, previousY;
  Inspector(Context context, Bitmap image) {
    super(context);
    photo = image;
    setBackgroundColor(0xff272827);
    setContentDescription("Vista al cien por ciento. Arrastra para revisar los detalles.");
  }
  @Override
  protected void onSizeChanged(int w, int h, int oldW, int oldH) {
    x = (w - photo.getWidth()) / 2f;
    y = (h - photo.getHeight()) / 2f;
  }
  @Override
  protected void onDraw(Canvas canvas) {
    int left = Math.round(x), top = Math.round(y);
    canvas.drawBitmap(
        photo, null, new Rect(left, top, left + photo.getWidth(), top + photo.getHeight()), null);
  }
  @Override
  public boolean onTouchEvent(MotionEvent e) {
    if (e.getActionMasked() == MotionEvent.ACTION_MOVE) {
      if (photo.getWidth() > getWidth())
        x = Math.max(getWidth() - photo.getWidth(), Math.min(0, x + e.getX() - previousX));
      if (photo.getHeight() > getHeight())
        y = Math.max(getHeight() - photo.getHeight(), Math.min(0, y + e.getY() - previousY));
      invalidate();
    }
    previousX = e.getX();
    previousY = e.getY();
    return true;
  }
}
