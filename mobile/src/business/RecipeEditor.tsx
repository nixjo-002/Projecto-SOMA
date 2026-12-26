import { FieldIssue } from "./editorFields";
import { BusinessInput } from "./BusinessInput";
import { Photo, pickPhoto } from "./Photo";
import { ItemIcon } from "./ItemIcon";
import { StageList, StageEditor } from "./RecipeStages";
import { currentIds } from "./offerHistory";
import { useRef, useMemo, useState, useEffect } from "react";
import { type TextInput, Image, Keyboard, Text, View, Animated, AccessibilityInfo } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, type Session } from "../api";
import { brand } from "../brand";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { useSetting } from "../components/SomaMascot";
import Tap from "../components/Tap";
import { useMovementDraft } from "../updateAccess";
import { Card, Eyebrow, s } from "../member/ui";
import { Sheet, Field, FormError, PrimaryButton, GhostButton } from "../member/finance/kit";
import { Browse, Choice } from "./Browse";
import { money, unitPrice, portions, recipeChoices, recipeName, type Recipe, type Workshop } from "./model";
import {
  basics,
  draftFor,
  ingredients,
  readLine,
  recipeBody,
  times,
  type Draft,
  type Line,
} from "./recipeDraft";

const titles = ["Rendimiento", "Ingredientes", "Tiempo y costos", "Revisión"];
type Props = { data: Workshop; original?: Recipe; session: Session; close: () => void; saved: () => void };
type Editing = { index: number; part: boolean; id: string; quantity: string; waste: string };

export function RecipeEditor({ data, original, session, close, saved }: Props) {
  useMovementDraft(true);
  const [initial] = useState(() => draftFor(original));
  const [draft, setDraft] = useState(initial);
  const [photo, setPhoto] = useState<string>();
  const [removePhoto, remove] = useState(false);
  async function choosePhoto() {
    try {
      fail("");
      const image = await pickPhoto();
      if (image) setPhoto(image);
    } catch (e) {
      fail(e instanceof Error ? e.message : "No se pudo abrir la foto.");
    }
  }
  const [step, setStep] = useState(0);
  const [line, edit] = useState<Editing>();
  const [error, setError] = useState("");
  const [issue, setIssue] = useState<FieldIssue>();
  const inputs = useRef<Record<string, TextInput | null>>({});
  function fail(message: string) {
    setIssue(undefined);
    setError(message);
  }
  function controls(key: string, next?: string) {
    return {
      ref: (node: TextInput | null) => {
        inputs.current[key] = node;
      },
      invalid: issue?.key === key,
      selectTextOnFocus: key !== "name" && key !== "steps",
      ...(next
        ? {
            returnKeyType: "next" as const,
            submitBehavior: "submit" as const,
            onSubmitEditing: () => inputs.current[next]?.focus(),
          }
        : {}),
    };
  }
  function warning(key: string) {
    return issue?.key === key ? (
      <Text
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={{ color: "#B42318", fontSize: 14, lineHeight: 19 }}
      >
        {issue.message}
      </Text>
    ) : null;
  }
  const [busy, setBusy] = useState(false);
  const [dialog, show] = useState<SomaDialogSpec | null>(null);
  const offers = useMemo(() => new Map(data.offers.map((o) => [o.id, o])), [data.offers]);
  const current = useMemo(() => currentIds(data.offers), [data.offers]);
  const editingOffer = line && !line.part ? line.id : undefined;
  const options = useMemo(
    () =>
      data.offers
        .filter((o) => current.has(o.id) || o.id === editingOffer)
        .map((o) => ({ key: o.id, label: o.name + " " + o.supplier + " " + o.size + " " + o.unit })),
    [data.offers, current, editingOffer],
  );
  const selected = line && !line.part ? offers.get(line.id) : undefined;
  const selectedPart = line?.part ? line.id : undefined;
  const subOptions = useMemo(
    () => (selectedPart !== undefined ? recipeChoices(data.recipes, selectedPart, original?.family) : []),
    [data.recipes, selectedPart, original?.family],
  );
  const counts = draft.lines.filter((i) => "offer" in i).length;
  function update(patch: Partial<Draft>) {
    setDraft({ ...draft, ...patch });
    fail("");
  }
  function page(n: number) {
    Keyboard.dismiss();
    edit(undefined);
    fail("");
    setStep(n);
  }
  function ask(title: string, message: string, label: string, action: () => void) {
    show({
      title,
      message,
      tone: "danger",
      actions: [
        { label, tone: "danger", onPress: action },
        { label: "Seguir editando", tone: "cancel" },
      ],
    });
  }
  function stop() {
    if (line)
      return ask(
        "¿Descartar esta edición?",
        "Los demás ingredientes se conservarán.",
        "Volver a ingredientes",
        () => page(1),
      );
    if (draft !== initial || photo || removePhoto)
      return ask(
        "¿Descartar los cambios?",
        "Se perderán los cambios de los cuatro pasos.",
        "Descartar cambios",
        close,
      );
    close();
  }
  function start(index: number, part: boolean) {
    const item = draft.lines[index];
    Keyboard.dismiss();
    fail("");
    edit({
      index,
      part,
      id: item ? ("recipe" in item ? item.recipe : item.offer) : "",
      quantity: item ? String(item.quantity) : part ? "1" : "",
      waste: item && "waste" in item ? String(item.waste) : "0",
    });
  }
  async function next() {
    if (busy) return;
    fail("");
    try {
      if (line) {
        const entry = readLine(line.part, line.id, line.quantity, line.waste);
        const lines = [...draft.lines];
        lines[line.index] = entry;
        ingredients(lines);
        update({ lines });
        page(1);
        return;
      }
      if (step === 0) basics(draft);
      if (step === 1) ingredients(draft.lines);
      if (step === 2) times(draft);
      if (step < 3) {
        page(step + 1);
        return;
      }
      setBusy(true);
      await api("business/recipes", session, { ...recipeBody(draft, original?.id), photo, removePhoto });
      saved();
    } catch (e) {
      if (e instanceof FieldIssue && inputs.current[e.key]) {
        setIssue(e);
        requestAnimationFrame(() => inputs.current[e.key]?.focus());
      } else {
        Keyboard.dismiss();
        fail((e as Error).message);
      }
    } finally {
      setBusy(false);
    }
  }
  function field(key: Exclude<keyof Draft, "lines" | "stages">, label: string, hint?: string) {
    const next: Record<string, string> = {
      name: "portions",
      active: "waiting",
      waiting: "hourly",
      hourly: "extras",
      extras: "steps",
    };
    const text = key === "steps" || key === "name";
    return (
      <Field label={label} hint={hint}>
        {warning(key)}
        <BusinessInput
          {...controls(key, next[key])}
          placeholder={key === "name" ? "Ej. Brownies" : undefined}
          accessibilityLabel={label}
          value={draft[key]}
          maxLength={key === "steps" ? 2000 : 90}
          multiline={key === "steps"}
          keyboardType={
            text ? "default" : key === "extras" || key === "hourly" ? "decimal-pad" : "number-pad"
          }
          onChangeText={(v) => update({ [key]: v })}
        />
      </Field>
    );
  }
  function describe(item: Line) {
    if ("recipe" in item) return recipeName(data.recipes, item.recipe) + " · " + portions(item.quantity);
    const o = offers.get(item.offer);
    return (
      (o?.name ?? "Insumo") +
      " · " +
      item.quantity +
      " " +
      o?.unit +
      " · " +
      o?.supplier +
      (item.waste ? " · Merma " + item.waste + " %" : "")
    );
  }
  function illustration(item: Line) {
    const offer = "offer" in item ? offers.get(item.offer) : undefined;
    return (
      <ItemIcon
        name={offer?.name ?? describe(item)}
        icon={offer?.icon}
        kind={offer ? "supply" : "product"}
        size={40}
      />
    );
  }
  const cover = photo ? (
    <Image
      accessibilityLabel="Foto de la receta"
      style={{ width: 74, height: 74, borderRadius: 16 }}
      source={{ uri: "data:image/jpeg;base64," + photo }}
    />
  ) : original?.pictured && !removePhoto ? (
    <Photo source="recipes" session={session} id={original.id} size={74} />
  ) : (
    <ItemIcon name={draft.name} size={68} />
  );
  const key = line ? "line" : String(step);
  const opacity = useStepTransition(key);
  const total = step === 3 ? times(draft) : null;
  return (
    <Sheet
      visible
      fullHeight
      pageKey={key}
      title={original ? "Editar receta" : "Nueva receta"}
      subtitle={step ? draft.name : data.shop.name}
      onClose={stop}
      busy={busy}
    >
      <Animated.View style={{ opacity, gap: 8 }}>
        <View style={s.row}>
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[s.title, { flex: 1 }]}>
            {line ? (line.part ? "Subreceta" : "Ingrediente") : titles[step]}
          </Text>
          <Eyebrow>{step + 1} de 4</Eyebrow>
        </View>
        <View style={s.row}>
          {titles.map((t, i) => (
            <View
              key={t}
              style={{
                height: 5,
                flex: 1,
                borderRadius: 5,
                backgroundColor: i <= step ? brand.forest : brand.line,
              }}
            />
          ))}
        </View>
      </Animated.View>
      {step === 0 && (
        <>
          <View style={s.row}>
            {cover}
            <View style={{ flex: 1 }}>{field("name", "Nombre de la receta")}</View>
          </View>
          <GhostButton
            label={photo || original?.pictured ? "Cambiar foto" : "Agregar foto"}
            onPress={choosePhoto}
          />
          {photo ? (
            <GhostButton label="Descartar foto nueva" onPress={() => setPhoto(undefined)} />
          ) : (
            original?.pictured && (
              <GhostButton
                label={removePhoto ? "Conservar foto" : "Quitar foto"}
                onPress={() => remove(!removePhoto)}
              />
            )
          )}
          {field("portions", "Porciones vendibles por tanda", "Si una bandeja rinde 12 piezas, escribe 12.")}
          {original && (
            <Text style={s.small}>
              Guardar crea la versión {original.revision + 1}. Tus productos y otras recetas conservarán la
              versión anterior.
            </Text>
          )}
        </>
      )}
      {step === 1 && !line && (
        <>
          <Text style={s.text}>
            {draft.lines.length
              ? "Toca una línea para cambiarla o quitarla."
              : "Agrega lo que necesitas para una tanda de " + portions(Number(draft.portions)) + "."}
          </Text>
          {counts < 80 && (
            <GhostButton label="+ Agregar ingrediente" onPress={() => start(draft.lines.length, false)} />
          )}
          {draft.lines.length - counts < 20 && data.recipes.some((r) => r.family !== original?.family) && (
            <GhostButton label="+ Agregar subreceta" onPress={() => start(draft.lines.length, true)} />
          )}
          {!!draft.lines.length && (
            <Browse items={draft.lines} label={describe} hint="Buscar en esta receta">
              {(item) => (
                <Tap
                  key={draft.lines.indexOf(item)}
                  accessibilityRole="button"
                  onPress={() => start(draft.lines.indexOf(item), "recipe" in item)}
                  style={[
                    s.row,
                    { minHeight: 52, padding: 12, backgroundColor: brand.paper, borderRadius: 14 },
                  ]}
                >
                  {illustration(item)}
                  <Text style={[s.label, { flex: 1 }]}>{describe(item)}</Text>
                  <Ionicons name="create-outline" color={brand.forest} size={21} />
                </Tap>
              )}
            </Browse>
          )}
        </>
      )}
      {line && (
        <>
          <Choice
            hint={line.part ? "Buscar receta" : "Buscar insumo o proveedor"}
            renderOption={
              line.part
                ? undefined
                : (key) => {
                    const o = offers.get(key)!;
                    return (
                      <View style={[s.row, { flex: 1 }]}>
                        <ItemIcon name={o.name} icon={o.icon} kind="supply" size={40} />
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={s.label}>
                            {o.name} · {o.supplier}
                          </Text>
                          {!current.has(key) && <Text style={s.small}>Precio anterior</Text>}
                          <Text style={s.small}>
                            {money(o.cents)} por {o.size} {o.unit}
                          </Text>
                          <Text style={{ fontSize: 15, color: brand.forest, fontWeight: "700" }}>
                            {unitPrice(o)}
                          </Text>
                        </View>
                      </View>
                    );
                  }
            }
            items={line.part ? subOptions : options}
            selected={line.id}
            onPick={(id) => {
              edit({ ...line, id });
              fail("");
            }}
          />
          <Field
            label={
              line.part
                ? "Porciones necesarias"
                : "Cantidad útil" + (selected ? " (" + selected.unit + ")" : "")
            }
          >
            {warning("quantity")}
            <BusinessInput
              {...controls("quantity", line.part ? undefined : "waste")}
              keyboardType="number-pad"
              accessibilityLabel="Cantidad necesaria"
              value={line.quantity}
              onChangeText={(quantity) => {
                edit({ ...line, quantity });
                fail("");
              }}
            />
          </Field>
          {!line.part && (
            <>
              <Field label="Merma (%)" hint="Deja 0 si aprovechas todo el ingrediente.">
                {warning("waste")}
                <BusinessInput
                  {...controls("waste")}
                  keyboardType="number-pad"
                  accessibilityLabel="Merma"
                  value={line.waste}
                  onChangeText={(waste) => {
                    edit({ ...line, waste });
                    fail("");
                  }}
                />
              </Field>
              {selected &&
                /^\d+$/.test(line.quantity) &&
                Number(line.quantity) > 0 &&
                Number(line.quantity) <= 1e7 &&
                /^\d{1,2}$/.test(line.waste) && (
                  <Text style={s.label}>
                    Antes de la merma ·{" "}
                    {((Number(line.quantity) * 100) / (100 - Number(line.waste))).toFixed(2)} {selected.unit}
                  </Text>
                )}
            </>
          )}
        </>
      )}
      {step === 2 && (
        <>
          {!draft.stages.length && (
            <>
              {field("active", "Trabajo activo (min)", "Solo el tiempo que dedicas a esta preparación.")}
              {field(
                "waiting",
                "Horno, enfriado o espera (min)",
                "La espera suma tiempo sin aumentar la mano de obra.",
              )}
            </>
          )}
          <StageEditor
            draft={draft}
            update={update}
            confirmRemove={(i, action) =>
              ask(
                "¿Quitar la etapa " + (i + 1) + "?",
                "Se eliminarán su instrucción y sus minutos.",
                "Quitar",
                action,
              )
            }
          />
          {field("hourly", "Valor de tu hora (USD)", "Escribe 0 si decides excluir tu tiempo.")}
          {field("extras", "Energía y otros costos (USD)")}
          {field("steps", draft.stages.length ? "Notas adicionales (opcional)" : "Preparación (opcional)")}
        </>
      )}
      {total && (
        <>
          <Card>
            <View style={s.row}>
              {cover}
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.title}>{portions(Number(draft.portions))}</Text>
                <Text style={s.text}>{total.active + total.waiting} min por tanda</Text>
              </View>
            </View>
            <View style={s.divider} />
            {[
              ["Trabajo", total.active + " min a " + money(total.hourly) + "/h"],
              ["Espera", total.waiting + " min"],
              ["Otros costos", money(total.extras)],
            ].map(([label, value]) => (
              <View key={label} style={[s.row, { flexWrap: "wrap", justifyContent: "space-between" }]}>
                <Text style={s.text}>{label}</Text>
                <Text style={s.label}>{value}</Text>
              </View>
            ))}
            {counts < draft.lines.length && (
              <Text style={s.small}>Al cotizar se suman las tandas y los tiempos de las subrecetas.</Text>
            )}
          </Card>
          <Eyebrow>Composición de la tanda</Eyebrow>
          <Browse items={draft.lines} label={describe} hint="Buscar en la tanda">
            {(item) => (
              <View style={s.row} key={draft.lines.indexOf(item)}>
                {illustration(item)}
                <Text style={[s.text, { flex: 1 }]}>{describe(item)}</Text>
              </View>
            )}
          </Browse>
          <StageList stages={total.stages} />
          {!!draft.steps && <Text style={s.text}>{draft.steps}</Text>}
          <GhostButton label="Corregir ingredientes" disabled={busy} onPress={() => page(1)} />
        </>
      )}
      {!!error && <FormError text={error} />}
      <PrimaryButton
        disabled={step === 1 && !line && !draft.lines.length}
        busy={busy}
        label={
          line
            ? line.part
              ? "Aceptar subreceta"
              : "Aceptar ingrediente"
            : step === 3
              ? original
                ? "Guardar versión " + (original.revision + 1)
                : "Guardar receta"
              : step === 2
                ? "Revisar receta"
                : "Continuar"
        }
        onPress={next}
      />
      {line && draft.lines[line.index] && (
        <GhostButton
          label="Quitar de la receta"
          onPress={() =>
            ask("¿Quitar de la receta?", describe(draft.lines[line.index]), "Quitar", () => {
              update({ lines: draft.lines.filter((_, i) => i !== line.index) });
              page(1);
            })
          }
        />
      )}
      {step > 0 && (
        <GhostButton
          disabled={busy}
          label={line ? "Cancelar edición" : "Anterior"}
          onPress={() => (line ? stop() : page(step - 1))}
        />
      )}
      {dialog && <SomaDialog spec={dialog} onClose={() => show(null)} />}
    </Sheet>
  );
}

// Solo animamos la cabecera. El teclado y los campos responden desde el primer fotograma.
function useStepTransition(key: string) {
  const motion = useSetting("motion");
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!motion) return;
    let live = true;
    const stop = () => {
      opacity.stopAnimation();
      opacity.setValue(1);
    };
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (reduced) => {
      if (reduced) {
        live = false;
        stop();
      }
    });
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (!live || reduced) return;
        opacity.setValue(0.55);
        Animated.timing(opacity, {
          toValue: 1,
          duration: 150,
          useNativeDriver: true,
          isInteraction: false,
        }).start();
      })
      .catch(() => {});
    return () => {
      live = false;
      subscription.remove();
      stop();
    };
  }, [motion, opacity, key]);
  return opacity;
}
