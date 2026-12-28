package site.bancasoma.photolab;

import android.app.Activity;
import android.content.Intent;
import android.graphics.*;
import android.net.Uri;
import android.os.Bundle;
import android.view.*;
import android.widget.*;
import java.io.OutputStream;
import java.util.concurrent.*;

public final class Studio extends Activity {
  private final ExecutorService queue = Executors.newSingleThreadExecutor();
  private final String[] labels = {"Antes", "Escena", "Crema", "Salvia", "Noche", "PNG", "Enfoque",
      SetDesign.MORNING.title, SetDesign.PEARL.title, SetDesign.CLAY.title, SetDesign.WOOD.title,
      SetDesign.MARBLE.title};
  private final int[] colors = {0, 0, 0xfff6e7cd, 0xffc7dacf, 0xff202928, 0};
  private final Button[] controls = new Button[labels.length];
  private RetouchView image;
  private LinearLayout tools, sets;
  private Button edit, restore, erase;
  private boolean editing;
  private static final int SCENE = 1, PNG = 5, FOCUS = 6, FIRST_SET = 7;
  private HorizontalScrollView scroll;
  private TextView info;
  private Button pick, save;
  private Bitmap original, cut, shown;
  private static final int PRODUCT = -1;
  private int mode = PRODUCT;
  private Button product, inspect;
  private CheckBox sharp;
  private LinearLayout detailBar;
  private String stats = "";
  private Cutout engine;
  private Focus.Look look = Focus.Look.PRO;
  private Focus.Frame framing = Focus.Frame.FULL;
  private int amount = 100;
  private Bitmap effect;
  private Rect region, subject;
  private boolean effectSharp;
  private Focus.Look effectLook;
  private Button improve, format;
  private LinearLayout panel;
  private Button[] looks = new Button[Focus.Look.values().length];
  private SeekBar intensity;
  private TextView percent;

  private void selectFormat() {
    java.util.List<Focus.Frame> options = new java.util.ArrayList<>();
    for (Focus.Frame f : Focus.Frame.values()) {
      if (f.bounds(original.getWidth(), original.getHeight(), subject) != null)
        options.add(f);
    }
    String[] names = new String[options.size()];
    for (int i = 0; i < options.size(); i++) names[i] = options.get(i).label;
    showSheet(new android.app.AlertDialog.Builder(this)
            .setTitle("Formatos que conservan el producto")
            .setItems(names,
                (dialog, i) -> {
                  framing = options.get(i);
                  display(FOCUS);
                })
            .setNegativeButton("Cancelar", null));
  }

  private void buildPanel(LinearLayout root) {
    panel = new LinearLayout(this);
    panel.setOrientation(LinearLayout.VERTICAL);
    LinearLayout strip = new LinearLayout(this);
    for (Focus.Look style : Focus.Look.values()) {
      Button b = button(style.label, v -> {
        look = style;
        display(FOCUS);
      });
      b.setTextSize(14);
      b.setStateListAnimator(null);
      looks[style.ordinal()] = b;
    }
    pair(strip, looks);
    panel.addView(strip);
    LinearLayout slider = new LinearLayout(this);
    slider.setGravity(Gravity.CENTER_VERTICAL);
    percent = text("100 %", 14, 0xff24492f);
    intensity = new SeekBar(this);
    intensity.setMax(100);
    intensity.setProgress(amount);
    intensity.setContentDescription("Intensidad de la mejora");
    intensity.setProgressTintList(android.content.res.ColorStateList.valueOf(0xff255437));
    intensity.setThumbTintList(android.content.res.ColorStateList.valueOf(0xff255437));
    intensity.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
      boolean dragging;
      public void onStartTrackingTouch(SeekBar s) {
        dragging = true;
        save.setEnabled(false);
      }
      public void onProgressChanged(SeekBar s, int n, boolean user) {
        percent.setText(n + " %");
        if (!user)
          return;
        amount = n;
        image.strength(n);
        if (!dragging)
          display(FOCUS);
      }
      public void onStopTrackingTouch(SeekBar s) {
        dragging = false;
        display(FOCUS);
      }
    });
    slider.addView(text("Intensidad", 14, 0xff24492f));
    slider.addView(intensity, new LinearLayout.LayoutParams(0, dp(48), 1));
    slider.addView(percent, new LinearLayout.LayoutParams(dp(54), -2));
    panel.addView(slider);
    panel.setVisibility(View.GONE);
    root.addView(panel);
  }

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
    improve.setEnabled(!value && original != null);
    format.setEnabled(!value);
    for (Button b : looks) b.setEnabled(!value);
    intensity.setEnabled(!value);
    product.setEnabled(!value);
    inspect.setEnabled(!value && shown != null);
    sharp.setEnabled(!value && mode != 0);
    pick.setEnabled(!value);
    mark.setEnabled(!value);
    edit.setEnabled(!value && mode >= 2);
    if (!value && token != null && shown != null) {
      save.setText(shown == original ? "Mejorar con SOMA" : "Usar mejorada");
      if (shown == original)
        improve.setVisibility(View.GONE);
    }
    save.setEnabled(!value && original != null && (token != null || mode != 0));
    save.setAlpha(save.isEnabled() ? 1f : .45f);
    for (Button b : controls) b.setEnabled(!value && original != null);
  }
  private String token;
  public void onCreate(Bundle state) {
    super.onCreate(state);
    String id = getIntent().getStringExtra("somaPhoto");
    if (getPackageName().equals(getCallingPackage()) && id != null && id.matches("[a-f0-9-]{36}")) {
      token = id;
      labels[PNG] = "Blanco";
    }
    profiles = getSharedPreferences("studio-brands", MODE_PRIVATE);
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
    TextView title = text("Foto de producto", 26, 0xff13251a);
    title.setTypeface(Typeface.DEFAULT_BOLD);
    LinearLayout head = new LinearLayout(this);
    head.setGravity(Gravity.CENTER_VERTICAL);
    title.setTextSize(21);
    head.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
    improve = button("Mejorar", v -> display(FOCUS));
    improve.setContentDescription("Mejorar con SOMA");
    style(improve, true);
    improve.setVisibility(View.GONE);
    head.addView(improve, new LinearLayout.LayoutParams(-2, dp(46)));
    root.addView(head, new LinearLayout.LayoutParams(-1, dp(52)));
    detailBar = new LinearLayout(this);
    product = button("Producto", v -> display(PRODUCT));
    inspect = button("Ver 100 %", v -> {
      android.app.Dialog viewer =
          new android.app.Dialog(this, android.R.style.Theme_Material_NoActionBar);
      LinearLayout layout = new LinearLayout(this);
      layout.setOrientation(LinearLayout.VERTICAL);
      layout.addView(new Inspector(this, shown), new LinearLayout.LayoutParams(-1, 0, 1));
      layout.addView(button("Cerrar · " + shown.getWidth() + " × " + shown.getHeight() + " px",
                         b -> viewer.dismiss()),
          new LinearLayout.LayoutParams(-1, dp(54)));
      viewer.setContentView(layout);
      viewer.show();
    });
    sharp = new CheckBox(this);
    sharp.setText("Nitidez");
    sharp.setPadding(0, 0, dp(6), 0);
    sharp.setChecked(true);
    sharp.setOnClickListener(v -> display(mode));
    pair(detailBar, product, inspect);
    detailBar.addView(sharp, 1, new LinearLayout.LayoutParams(-2, dp(48)));
    root.addView(detailBar, new LinearLayout.LayoutParams(-1, dp(56)));
    detailBar.setVisibility(View.GONE);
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
        b.setTextSize(13);
        lp.width = 0;
        lp.setMargins(dp(2), 0, dp(2), dp(10));
        sets.addView(b, lp);
      } else
        row.addView(b, i == FOCUS ? 1 : -1, lp);
    }
    buildPanel(root);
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
    if (token != null) {
      save.setOnClickListener(v -> {
        if (shown == original)
          display(FOCUS);
        else
          usePhoto(shown);
      });
    }
    style(save, true);
    root.addView(save, new LinearLayout.LayoutParams(-1, dp(54)));
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, dp(52));
    lp.topMargin = dp(10);
    LinearLayout options = new LinearLayout(this);
    mark = button("Mi marca", v -> chooseBrand());
    mark.setVisibility(View.GONE);
    format = button("Formato", v -> selectFormat());
    format.setVisibility(View.GONE);
    pair(options, pick, edit, mark, format);
    if (token != null)
      ((LinearLayout.LayoutParams) pick.getLayoutParams()).weight = 1.55f;
    root.addView(options, lp);
    edit.setVisibility(View.GONE);
    style(pick, true);
    save.setVisibility(View.GONE);
    scroll.setVisibility(View.GONE);
    sets.setVisibility(View.GONE);
    info.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
    busy(false);
    setContentView(root);
    if (token != null && state == null)
      pick.performClick();
  }
  private void usePhoto(Bitmap photo) {
    busy(true);
    info.setText("Preparando la copia para tu negocio…");
    java.io.File output = new java.io.File(getCacheDir(), "soma-photo-" + token + ".jpg");
    queue.execute(() -> {
      try {
        UploadPhoto.write(photo, output);
        runOnUiThread(() -> {
          if (isFinishing() || isDestroyed()) {
            output.delete();
            return;
          }
          setResult(RESULT_OK);
          finish();
        });
      } catch (Exception | OutOfMemoryError e) {
        output.delete();
        runOnUiThread(() -> {
          info.setText("No se pudo preparar la foto. Vuelve a intentarlo.");
          busy(false);
        });
      }
    });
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
    image.compare(null, null, null);
    panel.setVisibility(View.GONE);
    improve.setVisibility(View.GONE);
    detailBar.setVisibility(View.GONE);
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
      effect = null;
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
  private android.content.SharedPreferences profiles;
  private Signature active, draft;
  private Button mark;
  private void activate(Signature profile) {
    active = profile;
    mark.setText(active == null ? "Mi marca" : "Marca ✓");
    mark.setContentDescription(active == null ? "Elegir marca" : "Marca activa: " + active.name);
    display(mode);
  }
  private void chooseBrand() {
    java.util.List<String> ids = Signature.ids(profiles);
    java.util.List<String> names = new java.util.ArrayList<>();
    names.add("Sin marca");
    for (String id : ids) names.add(profiles.getString(id + ".name", ""));
    names.add("＋ Crear marca");
    android.app.AlertDialog.Builder dialog =
        new android.app.AlertDialog.Builder(this)
            .setTitle("Marca del negocio")
            .setItems(names.toArray(new String[0]),
                (d, i) -> {
                  if (i == 0)
                    activate(null);
                  else if (i > ids.size())
                    editBrand(new Signature());
                  else
                    activate(new Signature(profiles, ids.get(i - 1)));
                })
            .setNegativeButton("Cancelar", null);
    if (active != null)
      dialog.setPositiveButton(
          "Editar activa", (d, i) -> editBrand(new Signature(profiles, active.id)));
    showSheet(dialog);
  }
  private android.graphics.drawable.GradientDrawable surface(int color, int radius) {
    android.graphics.drawable.GradientDrawable bg =
        new android.graphics.drawable.GradientDrawable();
    bg.setColor(color);
    bg.setCornerRadius(dp(radius));
    return bg;
  }
  private android.app.AlertDialog showSheet(android.app.AlertDialog.Builder builder) {
    android.app.AlertDialog sheet = builder.show();
    sheet.getWindow().setBackgroundDrawable(surface(0xfffaf9f5, 24));
    sheet.getWindow().setLayout(
        Math.min(dp(430), getResources().getDisplayMetrics().widthPixels - dp(36)), -2);
    for (int id : new int[] {-1, -2, -3}) {
      Button button = sheet.getButton(id);
      if (button == null || button.getVisibility() != View.VISIBLE)
        continue;
      button.setAllCaps(false);
      button.setTextColor(id == -3 ? 0xff963c32 : 0xff205332);
    }
    return sheet;
  }
  private void field(EditText input) {
    input.setBackground(surface(0xffedece5, 12));
    input.setPadding(dp(12), dp(10), dp(12), dp(10));
    input.setTextSize(16);
    input.setTextColor(0xff152d22);
    input.setMinHeight(dp(48));
  }

  private Bitmap previewEdges;
  private static Bitmap edges(Bitmap photo) {
    Bitmap strips = Bitmap.createBitmap(640, 256, Bitmap.Config.ARGB_8888);
    Canvas c = new Canvas(strips);
    int w = photo.getWidth();
    Paint p = new Paint(Paint.FILTER_BITMAP_FLAG);
    c.drawBitmap(photo, new Rect(0, 0, w, Math.max(1, w / 5)), new Rect(0, 0, 640, 128), p);
    c.drawBitmap(photo, new Rect(0, 4 * w / 5, w, w), new Rect(0, 128, 640, 256), p);
    return strips;
  }
  private void editBrand(Signature profile) {
    draft = profile;
    ScrollView scrollView = new ScrollView(this);
    LinearLayout form = new LinearLayout(this);
    form.setOrientation(LinearLayout.VERTICAL);
    form.setPadding(dp(22), dp(8), dp(22), dp(10));
    scrollView.addView(form);
    EditText name = new EditText(this);
    field(name);
    name.setHint("Ej. Casa Miel");
    name.setSingleLine(true);
    name.setFilters(new android.text.InputFilter[] {new android.text.InputFilter.LengthFilter(64)});
    name.setText(profile.name);
    form.addView(name);
    form.addView(text("Color de acento", 14, 0xff395242));
    EditText accent = new EditText(this);
    field(accent);
    accent.setSingleLine(true);
    accent.setHint("#27503E");
    accent.setText(profile.color);
    form.addView(accent);
    LinearLayout swatches = new LinearLayout(this);
    for (String code :
        new String[] {"#27503E", "#AB5835", "#BD8628", "#A94462", "#555381", "#243343"}) {
      Button swatch = button("", v -> accent.setText(code));
      swatch.setContentDescription("Usar color " + code);
      android.graphics.drawable.GradientDrawable bg =
          new android.graphics.drawable.GradientDrawable();

      bg.setColor(Color.parseColor(code));
      swatch.setStateListAnimator(null);
      bg.setShape(android.graphics.drawable.GradientDrawable.RECTANGLE);
      bg.setCornerRadius(dp(12));
      swatch.setBackground(bg);
      LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(36), 1);
      lp.setMargins(dp(3), dp(6), dp(3), dp(10));
      swatches.addView(swatch, lp);
    }
    form.addView(swatches);
    View preview = new View(this) {
      @Override
      protected void onDraw(Canvas canvas) {
        canvas.save();
        float scale = getWidth() / 1000f;
        canvas.translate(0, (getHeight() - scale * 200) / 2);
        canvas.scale(scale, scale);
        if (previewEdges != null) {
          int y = profile.bottom ? 128 : 0;
          canvas.drawBitmap(previewEdges, new Rect(0, y, 640, y + 128), new Rect(0, 0, 1000, 200),
              new Paint(Paint.FILTER_BITMAP_FLAG));
        }
        if (profile.bottom)
          canvas.translate(0, -800);
        if (profile.color.matches("#[0-9a-fA-F]{6}"))
          profile.paint(canvas);
        canvas.restore();
      }
    };
    preview.setBackground(surface(0xffd9d5cb, 14));
    preview.setClipToOutline(true);
    form.addView(preview, 0, new LinearLayout.LayoutParams(-1, dp(66)));
    form.addView(text("Nombre del negocio", 14, 0xff395242), 1);
    CheckBox solo = new CheckBox(this), dark = new CheckBox(this), bottom = new CheckBox(this);
    solo.setText("Solo logotipo");
    solo.setChecked(profile.solo);
    solo.setEnabled(profile.logo != null);
    dark.setText("Fondo oscuro para la firma");
    dark.setChecked(profile.dark);
    bottom.setText("Firma en la parte inferior");
    bottom.setChecked(profile.bottom);
    LinearLayout logos = new LinearLayout(this);
    Button select = button("Elegir logo", v -> {});
    Button removeLogo = button("Quitar logo", v -> {
      profile.logo = null;
      preview.invalidate();
      solo.setChecked(false);
      solo.setEnabled(false);
      v.setVisibility(View.GONE);
    });
    removeLogo.setVisibility(profile.logo == null ? View.GONE : View.VISIBLE);
    pair(logos, select, removeLogo);
    form.addView(logos);
    for (CheckBox check : new CheckBox[] {solo, dark, bottom}) check.setMinHeight(dp(44));
    form.addView(solo);
    form.addView(dark);
    form.addView(bottom);
    Runnable collect = () -> {
      profile.name = name.getText().toString().trim();
      profile.color = accent.getText().toString().trim();
      profile.solo = solo.isChecked();
      profile.dark = dark.isChecked();
      profile.bottom = bottom.isChecked();
    };
    Runnable refresh = () -> {
      collect.run();
      preview.invalidate();
    };
    android.text.TextWatcher watch = new android.text.TextWatcher() {
      public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
      public void onTextChanged(CharSequence s, int a, int b, int c) {}
      public void afterTextChanged(android.text.Editable e) {
        refresh.run();
      }
    };
    name.addTextChangedListener(watch);
    accent.addTextChangedListener(watch);
    for (CheckBox check : new CheckBox[] {solo, dark, bottom})
      check.setOnCheckedChangeListener((v, b) -> refresh.run());
    android.app.AlertDialog.Builder builder = new android.app.AlertDialog.Builder(this)
                                                  .setTitle("Firma de estudio")
                                                  .setView(scrollView)
                                                  .setPositiveButton("Aplicar", null)
                                                  .setNegativeButton("Cancelar", null);
    if (profiles.contains(profile.id + ".name")) {
      builder.setNeutralButton("Eliminar",
          (dialog, i)
              -> new android.app.AlertDialog.Builder(this)
                  .setTitle("¿Eliminar la marca guardada?")
                  .setMessage("Se borrará solo este perfil del dispositivo.")
                  .setNegativeButton("Cancelar", null)
                  .setPositiveButton("Eliminar",
                      (confirmation, j) -> {
                        profile.remove(profiles);
                        activate(null);
                      })
                  .show());
    }
    android.app.AlertDialog dialog = showSheet(builder);
    select.setOnClickListener(v -> {
      collect.run();
      dialog.dismiss();
      startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                                 .addCategory(Intent.CATEGORY_OPENABLE)
                                 .setType("image/*"),
          3);
    });
    dialog.getButton(android.app.AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
      collect.run();
      if (profile.name.isEmpty()) {
        name.setError("Escribe el nombre");
        return;
      }
      if (!profile.color.matches("#[0-9a-fA-F]{6}")) {
        accent.setError("Usa un color como #27503E");
        return;
      }
      for (String key : Signature.ids(profiles)) {
        if (!key.equals(profile.id)
            && profile.name.equalsIgnoreCase(profiles.getString(key + ".name", ""))) {
          name.setError("Ya existe una marca con ese nombre");
          return;
        }
      }
      dialog.dismiss();
      busy(true);
      queue.execute(() -> {
        profile.save(profiles);
        runOnUiThread(() -> {
          if (!isDestroyed())
            activate(profile);
        });
      });
    });
  }
  private void display(int next) {
    mode = next;
    image.compare(null, null, null);
    if (next != FOCUS)
      effect = null;
    for (Focus.Look item : Focus.Look.values()) {
      Button b = looks[item.ordinal()];
      style(b, item == look);
      b.setSelected(item == look);
    }
    boolean sharpen = sharp.isChecked() && next != 0;
    style(product, next == PRODUCT);
    if (next >= 2 && cut == null)
      info.setText("Separando el producto…");
    busy(true);
    for (int i = 0; i < controls.length; i++) {
      Button b = controls[i];
      style(b, i == mode);
      b.setSelected(i == mode);
      if (i >= FIRST_SET) {
        int[] tones = {0xff985317, 0xff754b71, 0xff883c27, 0xff684323, 0xff434c53};
        int[] tints = {0xffffe6bc, 0xffefdeee, 0xfff5d6c6, 0xffeadcc9, 0xffe2e6e6};
        int k = i - FIRST_SET;
        ((android.graphics.drawable.GradientDrawable) b.getBackground())
            .setColor(i == mode ? tones[k] : tints[k]);
        b.setTextColor(i == mode ? Color.WHITE : tones[k]);
      }
    }
    queue.execute(() -> {
      Bitmap result;
      try {
        if (next >= 2 && cut == null) {
          if (engine == null)
            engine = new Cutout(this);
          cut = engine.isolate(original);
          stats = engine.preferScene() ? "Recorte dudoso. Revisa el contorno."
                                       : "Revisa los bordes antes de guardar.";
        }
        if (next == 0)
          result = original;
        else if (next == PRODUCT)
          result = sharpen ? Detail.enhance(original) : original;
        else if (next == FOCUS) {
          if (effect == null || effectLook != look || effectSharp != sharpen) {
            effect = null;
            effect = Focus.render(original, cut, sharpen, look);
            effectLook = look;
            effectSharp = sharpen;
          }
          subject = engine.subjectPixels(original);
          if (!new Border(original).inside.equals(new Rect(0,0,original.getWidth(),original.getHeight())))
            subject.set(0,0,original.getWidth(),original.getHeight());
          int w = original.getWidth(), h = original.getHeight();
          region = framing.bounds(w, h, subject);
          if (region == null) {
            framing = Focus.Frame.FULL;
            region = new Rect(0, 0, w, h);
          }
          result = amount == 100 && framing == Focus.Frame.FULL
              ? effect
              : Focus.mix(original, effect, amount, region);
        } else if (next == SCENE) {
          result = Detail.scene(original, sharpen);
        } else {
          Bitmap foreground = sharpen ? Detail.enhance(cut) : cut;
          result = next >= FIRST_SET
              ? engine.studio(foreground, SetDesign.values()[next - FIRST_SET])
              : engine.compose(foreground, colors[next]);
          if (sharpen && foreground != result)
            foreground.recycle();
        }
        previewEdges = next >= FIRST_SET ? edges(result) : null;
        if (next >= FIRST_SET && active != null)
          active.draw(result);
      } catch (Exception | OutOfMemoryError e) {
        runOnUiThread(() -> {
          if (isDestroyed())
            return;
          mode = PRODUCT;
          effect = null;
          panel.setVisibility(View.GONE);
          format.setVisibility(View.GONE);
          improve.setVisibility(View.VISIBLE);
          style(product, true);
          for (Button b : controls) {
            style(b, false);
            b.setSelected(false);
          }
          sharp.setChecked(false);
          shown = original;
          image.setImageBitmap(shown);
          detailBar.setVisibility(View.VISIBLE);
          scroll.setVisibility(View.VISIBLE);
          sets.setVisibility(View.VISIBLE);
          save.setVisibility(View.VISIBLE);
          edit.setVisibility(View.GONE);
          mark.setVisibility(View.GONE);
          info.setText("No se pudo aplicar el acabado. Se muestra la foto original.");
          busy(false);
        });
        return;
      }
      runOnUiThread(() -> {
        if (isDestroyed())
          return;
        image.setPadding(0, 0, 0, 0);
        android.graphics.drawable.GradientDrawable backdropPanel =
            new android.graphics.drawable.GradientDrawable();
        backdropPanel.setCornerRadius(dp(20));
        backdropPanel.setColor(next == PNG ? (token == null ? 0xffdeded6 : Color.WHITE) : 0xfff8f6f1);
        image.setBackground(backdropPanel);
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
        detailBar.setVisibility(View.VISIBLE);
        panel.setVisibility(next == FOCUS ? View.VISIBLE : View.GONE);
        format.setVisibility(next == FOCUS ? View.VISIBLE : View.GONE);
        improve.setVisibility(next == FOCUS ? View.GONE : View.VISIBLE);
        mark.setVisibility(next >= FIRST_SET ? View.VISIBLE : View.GONE);
        edit.setVisibility(next >= 2 ? View.VISIBLE : View.GONE);
        scroll.setVisibility(View.VISIBLE);
        sets.setVisibility(next == FOCUS ? View.GONE : View.VISIBLE);
        save.setVisibility(View.VISIBLE);
        shown = result;
        image.setImageBitmap(shown);
        if (next == FOCUS)
          image.compare(original, effect, region);
        image.invalidateOutline();
        info.setText(next == PRODUCT ? shown.getWidth() + " × " + shown.getHeight() + " px · "
                    + (sharpen ? "Nitidez suave" : "Sin ajustes") + " · Foto completa"
                : next >= FIRST_SET ? labels[next] + " · " + shown.getWidth() + " × "
                    + shown.getHeight() + " px · " + (active == null ? "Sin marca" : active.name)
                : next == 0     ? "Foto original"
                : next == FOCUS ? framing.label + " · Desliza la foto para comparar."
                : next == SCENE ? "Luz automática · Conserva toda la escena."
                                : (next == PNG ? "Fondo transparente · " : "") + stats);
        if (token != null && next == PNG)
          info.setText("Se guardará sobre fondo blanco.");
        if (next >= FIRST_SET) {
          if (engine.preferScene())
            info.setText("Recorte dudoso. Revisa los bordes al 100 %.");
          else if (engine.enlarged(cut, SetDesign.values()[next - FIRST_SET]))
            info.setText("Producto ampliado. Para más detalle, toma la foto más cerca.");
        }
        busy(false);
      });
    });
  }
  protected void onActivityResult(int request, int result, Intent data) {
    super.onActivityResult(request, result, data);
    if (request == 3) {
      if (draft == null)
        return;
      if (result != RESULT_OK || data == null || data.getData() == null) {
        editBrand(draft);
        return;
      }
      busy(true);
      queue.execute(() -> {
        try {
          draft.logo =
              Signature.decode(ImageDecoder.createSource(getContentResolver(), data.getData()));
        } catch (Exception | OutOfMemoryError ex) {
          runOnUiThread(
              () -> Toast.makeText(this, "No se pudo abrir el logo", Toast.LENGTH_SHORT).show());
        }
        runOnUiThread(() -> {
          if (!isDestroyed()) {
            busy(false);
            editBrand(draft);
          }
        });
      });
      return;
    }
    if (result != RESULT_OK || data == null || data.getData() == null) {
      if (request == 1 && token != null)
        finish();
      return;
    }
    Uri uri = data.getData();
    busy(true);
    info.setText(request == 1 ? "Abriendo la foto…" : "Guardando…");
    if (request == 2 && shown == null) {
      busy(false);
      info.setText("Vuelve a elegir la foto.");
      return;
    }
    queue.execute(() -> {
      try {
        if (request == 1) {
          Bitmap source = Cutout.decode(ImageDecoder.createSource(getContentResolver(), uri));
          runOnUiThread(() -> {
            if (isDestroyed())
              return;
            effect = null;
            amount = 100;
            intensity.setProgress(amount);
            framing = Focus.Frame.FULL;
            look = Focus.Look.PRO;
            original = source;
            if (token != null) {
              pick.setText("Usar original");
              pick.setOnClickListener(v -> usePhoto(original));
            }
            cut = null;
            shown = null;
            image.setImageDrawable(null);
            display(token == null ? PRODUCT : 0);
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
