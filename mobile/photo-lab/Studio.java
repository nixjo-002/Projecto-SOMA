package site.bancasoma.photolab;

import android.app.Activity;
import android.content.Intent;
import android.graphics.*;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.*;
import android.widget.*;
import java.io.OutputStream;
import java.util.concurrent.*;

public final class Studio extends Activity {
  private final ExecutorService queue = Executors.newSingleThreadExecutor();
  private final String[] labels = {"Antes", "Escena", "Crema", "Salvia", "Noche", "PNG",
      SetDesign.MORNING.title, SetDesign.PEARL.title, SetDesign.CLAY.title};
  private final int[] colors = {0, 0, 0xfff6e7cd, 0xffc7dacf, 0xff202928, 0};
  private final Button[] controls = new Button[labels.length];
  private RetouchView image;
  private LinearLayout tools, sets;
  private Button edit, restore, erase;
  private boolean editing;
  private static final int SCENE = 1, PNG = 5, FIRST_SET = 6;
  private HorizontalScrollView scroll;
  private TextView info;
  private Button pick, save;
  private Bitmap original, cut, shown;
  private int mode = 2;
  private String stats = "";
  private Cutout engine;
  private int dp(int value) {
    return Math.round(value * getResources().getDisplayMetrics().density);
  }
  private TextView text(String value, int size, int color) {
    TextView v = new TextView(this);
    v.setText(value);
    v.setTextSize(size);
    v.setTextColor(color);
    v.setPadding(0, dp(6), 0, dp(6));
    return v;
  }
  private void style(Button b, boolean on) {
    android.graphics.drawable.GradientDrawable bg =
        new android.graphics.drawable.GradientDrawable();
    bg.setColor(on ? 0xff1e4d2b : 0xffeceae1);
    bg.setCornerRadius(dp(16));
    b.setBackground(bg);
    b.setTextColor(on ? Color.WHITE : 0xff174229);
  }
  private Button button(String name, View.OnClickListener action) {
    Button b = new Button(this);
    b.setAllCaps(false);
    b.setText(name);
    b.setTextSize(15);
    b.setMinWidth(0);
    b.setPadding(dp(14), 0, dp(14), 0);
    b.setOnClickListener(action);
    style(b, false);
    return b;
  }
  private void busy(boolean value) {
    pick.setEnabled(!value);
    edit.setEnabled(!value && mode >= 2);
    save.setEnabled(!value && cut != null && mode != 0);
    save.setAlpha(save.isEnabled() ? 1f : .45f);
    for (Button b : controls) b.setEnabled(!value && cut != null);
  }
  public void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().getDecorView().setSystemUiVisibility(
        View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setBackgroundColor(0xfff8f6f1);
    root.setOnApplyWindowInsetsListener((v, i) -> {
      int pad = dp(18);
      v.setPadding(pad + i.getSystemWindowInsetLeft(), dp(12) + i.getSystemWindowInsetTop(),
          pad + i.getSystemWindowInsetRight(), dp(12) + i.getSystemWindowInsetBottom());
      return i;
    });
    TextView tag = text("SOMA   /   FOTO LOCAL", 12, 0xff37644c);
    tag.setLetterSpacing(.14f);
    root.addView(tag);
    TextView title = text("Fondo de producto", 26, 0xff13251a);
    title.setTypeface(Typeface.DEFAULT_BOLD);
    root.addView(title);
    image = new RetouchView(this);
    image.setScaleType(ImageView.ScaleType.FIT_CENTER);
    android.graphics.drawable.GradientDrawable backdrop =
        new android.graphics.drawable.GradientDrawable(
            android.graphics.drawable.GradientDrawable.Orientation.TL_BR,
            new int[] {0xfff8e7c9, 0xffe9cca2});
    backdrop.setCornerRadius(dp(24));
    image.setBackground(backdrop);
    image.setPadding(dp(36), 0, dp(36), 0);
    try (java.io.InputStream sample = getAssets().open("ejemplo.webp")) {
      image.setImageBitmap(BitmapFactory.decodeStream(sample));
    } catch (java.io.IOException ignored) {
    }
    image.setContentDescription("Vista previa del producto");
    root.addView(image, new LinearLayout.LayoutParams(-1, 0, 1));
    info = text(
        "Elige una foto con un producto en primer plano. La edición se hace en este dispositivo.",
        14, 0xff395242);
    info.setMinLines(2);
    root.addView(info);
    scroll = new HorizontalScrollView(this);
    scroll.setHorizontalScrollBarEnabled(false);
    scroll.setFillViewport(true);
    LinearLayout row = new LinearLayout(this);
    scroll.addView(row);
    root.addView(scroll);
    sets = new LinearLayout(this);
    root.addView(sets);
    for (int i = 0; i < labels.length; i++) {
      int index = i;
      Button b = button(labels[i], v -> display(index));
      b.setTextSize(14);
      b.setMinimumWidth(dp(48));
      b.setPadding(dp(4), 0, dp(4), 0);
      b.setStateListAnimator(null);
      controls[i] = b;
      LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, dp(48), 1);
      lp.setMargins(dp(1), dp(5), dp(1), dp(8));
      if (i >= FIRST_SET) {
        b.setTextSize(15);
        lp.width = 0;
        lp.setMargins(dp(2), 0, dp(2), dp(10));
        sets.addView(b, lp);
      } else
        row.addView(b, lp);
    }
    tools = new LinearLayout(this);
    tools.setOrientation(LinearLayout.VERTICAL);
    LinearLayout brushes = new LinearLayout(this);
    restore = button("Recuperar", v -> brush(true));
    erase = button("Borrar", v -> brush(false));
    pair(brushes, restore, erase, button("Deshacer", v -> image.undo()));
    tools.addView(brushes);
    SeekBar width = new SeekBar(this);
    width.setContentDescription("Diámetro del pincel");
    width.setMin(3);
    width.setMax(44);
    width.setProgress(image.diameter);
    width.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
      public void onStartTrackingTouch(SeekBar b) {}
      public void onStopTrackingTouch(SeekBar b) {}
      public void onProgressChanged(SeekBar b, int value, boolean user) {
        image.diameter = value;
        if (user)
          info.setText("Pincel de " + value + " dp");
      }
    });
    tools.addView(width, new LinearLayout.LayoutParams(-1, dp(48)));
    LinearLayout actions = new LinearLayout(this);
    Button apply = button("Aplicar", v -> finishEdit(true));
    style(apply, true);
    pair(actions, button("Cancelar", v -> finishEdit(false)), apply);
    tools.addView(actions);
    tools.setVisibility(View.GONE);
    root.addView(tools);
    edit = button("Retocar", v -> startEdit());
    pick = button("Elegir foto",
        v
        -> startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                                      .addCategory(Intent.CATEGORY_OPENABLE)
                                      .setType("image/*"),
            1));
    save = button("Guardar PNG",
        v
        -> startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                                      .addCategory(Intent.CATEGORY_OPENABLE)
                                      .setType("image/png")
                                      .putExtra(Intent.EXTRA_TITLE, "SOMA-producto.png"),
            2));
    style(save, true);
    root.addView(save, new LinearLayout.LayoutParams(-1, dp(54)));
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, dp(52));
    lp.topMargin = dp(10);
    LinearLayout options = new LinearLayout(this);
    pair(options, pick, edit);
    root.addView(options, lp);
    edit.setVisibility(View.GONE);
    style(pick, true);
    save.setVisibility(View.GONE);
    scroll.setVisibility(View.GONE);
    sets.setVisibility(View.GONE);
    info.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
    busy(false);
    setContentView(root);
  }
  private void pair(LinearLayout row, Button... buttons) {
    for (Button b : buttons) {
      b.setPadding(dp(3), 0, dp(3), 0);
      LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(0, dp(48), 1);
      params.setMargins(dp(2), 0, dp(2), 0);
      row.addView(b, params);
    }
  }
  private void brush(boolean recover) {
    image.restore = recover;
    style(restore, recover);
    style(erase, !recover);
    info.setText(recover ? "Pinta sobre la parte que falta. Ajusta el tamaño con la barra."
                         : "Pinta sobre el fondo que quieres quitar.");
  }
  private void startEdit() {
    try {
      image.begin(original, cut);
    } catch (OutOfMemoryError e) {
      info.setText("Memoria insuficiente para retocar.");
      return;
    }
    editing = true;
    image.setBackgroundColor(0xffdeded6);
    image.setClipToOutline(false);
    scroll.setVisibility(View.GONE);
    sets.setVisibility(View.GONE);
    save.setVisibility(View.GONE);
    ((View) edit.getParent()).setVisibility(View.GONE);
    tools.setVisibility(View.VISIBLE);
    brush(true);
  }
  private void finishEdit(boolean apply) {
    cut = image.finish(apply);
    editing = false;
    tools.setVisibility(View.GONE);
    ((View) edit.getParent()).setVisibility(View.VISIBLE);
    if (apply) {
      stats = "Retoque aplicado · Revisa el resultado.";
      queue.execute(() -> engine.reframe(cut));
    }
    display(apply && mode < 2 ? 2 : mode);
  }
  @Override
  public void onBackPressed() {
    if (editing)
      finishEdit(false);
    else
      super.onBackPressed();
  }
  private void display(int next) {
    mode = next;
    busy(true);
    for (int i = 0; i < controls.length; i++) {
      Button b = controls[i];
      style(b, i == mode);
      b.setSelected(i == mode);
      if (i >= FIRST_SET) {
        int[] tones = {0xff985317, 0xff754b71, 0xff883c27};
        int[] tints = {0xffffe6bc, 0xffefdeee, 0xfff5d6c6};
        int k = i - FIRST_SET;
        ((android.graphics.drawable.GradientDrawable) b.getBackground())
            .setColor(i == mode ? tones[k] : tints[k]);
        b.setTextColor(i == mode ? Color.WHITE : tones[k]);
      }
    }
    queue.execute(() -> {
      Bitmap result;
      try {
        result = next == 0      ? original
            : next == SCENE     ? Finish.light(original)
            : next >= FIRST_SET ? engine.studio(cut, SetDesign.values()[next - FIRST_SET])
                                : engine.compose(cut, colors[next]);
      } catch (OutOfMemoryError e) {
        runOnUiThread(() -> {
          if (!isDestroyed())
            display(PNG);
        });
        return;
      }
      runOnUiThread(() -> {
        if (isDestroyed())
          return;
        image.setPadding(0, 0, 0, 0);
        android.graphics.drawable.GradientDrawable panel =
            new android.graphics.drawable.GradientDrawable();
        panel.setCornerRadius(dp(20));
        panel.setColor(next == PNG ? 0xffdeded6 : 0xfff8f6f1);
        image.setBackground(panel);
        image.setOutlineProvider(new ViewOutlineProvider() {
          @Override
          public void getOutline(View view, Outline outline) {
            if (image.getDrawable() == null)
              return;
            RectF frame = new RectF(image.getDrawable().getBounds());
            image.getImageMatrix().mapRect(frame);
            Rect bounds = new Rect();
            frame.round(bounds);
            outline.setRoundRect(bounds, dp(18));
          }
        });
        image.setClipToOutline(true);
        style(pick, false);
        edit.setVisibility(next >= 2 ? View.VISIBLE : View.GONE);
        scroll.setVisibility(View.VISIBLE);
        sets.setVisibility(View.VISIBLE);
        save.setVisibility(View.VISIBLE);
        shown = result;
        image.setImageBitmap(shown);
        image.invalidateOutline();
        info.setText(next >= FIRST_SET ? labels[next] + " · " + shown.getWidth() + " × "
                    + shown.getHeight() + " px · Color original"
                : next == 0     ? "Foto original"
                : next == SCENE ? "Luz automática · Conserva toda la escena."
                                : (next == PNG ? "Fondo transparente · " : "") + stats);
        busy(false);
      });
    });
  }
  protected void onActivityResult(int request, int result, Intent data) {
    super.onActivityResult(request, result, data);
    if (result != RESULT_OK || data == null || data.getData() == null)
      return;
    Uri uri = data.getData();
    busy(true);
    info.setText(request == 1 ? "Separando el producto en tu dispositivo…" : "Guardando…");
    if (request == 2 && shown == null) {
      busy(false);
      info.setText("Vuelve a elegir la foto.");
      return;
    }
    queue.execute(() -> {
      try {
        if (request == 1) {
          long start = SystemClock.elapsedRealtime();
          Bitmap source = Cutout.decode(ImageDecoder.createSource(getContentResolver(), uri));
          if (engine == null)
            engine = new Cutout(this);
          Bitmap output = engine.isolate(source);
          long ms = SystemClock.elapsedRealtime() - start;
          boolean scene = engine.preferScene();
          String note = scene ? "Prueba otro encuadre." : "Revisa los bordes antes de guardar.";
          runOnUiThread(() -> {
            if (isDestroyed())
              return;
            original = source;
            cut = output;
            stats = ms + " ms · " + note;
            display(scene ? SCENE : 2);
          });
        } else {
          try (OutputStream out = getContentResolver().openOutputStream(uri, "w")) {
            if (out == null || !shown.compress(Bitmap.CompressFormat.PNG, 100, out))
              throw new java.io.IOException();
          }
          runOnUiThread(() -> {
            info.setText("Imagen guardada. Se conserva la foto original.");
            busy(false);
          });
        }
      } catch (Exception | OutOfMemoryError e) {
        runOnUiThread(() -> {
          info.setText(request == 1 ? "No se pudo procesar la foto. Prueba con otra imagen."
                                    : "No se pudo guardar. Elige otra ubicación.");
          busy(false);
        });
      }
    });
  }
  protected void onDestroy() {
    queue.execute(() -> {
      try {
        if (engine != null)
          engine.close();
      } catch (Exception ignored) {
      }
    });
    queue.shutdown();
    super.onDestroy();
  }
}
