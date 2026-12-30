import { storageOwner } from "./storageOwner";
import { stockId } from "./inventory";
import { readText, writeText } from "../offline/files";
import { requestId } from "../member/finance/input";
import { CakeScaleReview } from "./CakeScaleReview";
import { initialScale, scaleCake, type Basis } from "./cakeScale";
import { cakeRoles, isCake } from "./cake";
import { PurchaseRow } from "./PurchaseRow";
import {
  type CakeRole,
  money,
  unitPrice,
  portions,
  recipeChoices,
  recipeName,
  type Offer,
  type Recipe,
  type Workshop,
} from "./model";
import { Chips, Sheet, Field, FormError, PrimaryButton, GhostButton } from "../member/finance/kit";
import { PartSize, PartSummary, useRecipeReview } from "./RecipeParts";
import { IngredientAmount } from "./IngredientAmount";
import { measureIngredient, type Measurement } from "./recipeMeasure";
import { stockAmount } from "./purchaseReview";
import { Details } from "./Details";
import type { ReactNode } from "react";
import type { NextStep } from "./guidance";
import { CostGuide } from "./CostGuide";
import { withoutUtilities, serviceBreakdown, excludedServices, defaultEstimate, estimateCosts } from "./batchCosts";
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
import { Browse, Choice } from "./Browse";
import {
  basics,
  draftFor,
  draftCost,
  ingredients,
  readLine,
  recipeBody,
  times,
  preparation,
  type Draft,
  type Line,
} from "./recipeDraft";

const titles = ["Rendimiento", "Ingredientes", "Preparación", "Tu trabajo y gastos", "Revisión"];
type Props = {
  data: Workshop;
  original?: Recipe;
  cake?: boolean;
  recipeTemplate?: Recipe;
  session: Session;
  close: () => void;
  saved: (next?: NextStep) => void;
  supply: (done: (offer?: Offer) => void) => ReactNode;
};
type Editing = Measurement & { index: number; part: boolean; id: string; role?: CakeRole };

export function RecipeEditor({ data, original, recipeTemplate, cake = isCake(original ?? recipeTemplate), session, close, saved, supply }: Props) {
  useMovementDraft(true);
  const [initial] = useState(() => {
    const value = draftFor(original ?? recipeTemplate);
    if (recipeTemplate) value.name = "";
    else if (cake && !original) value.portions = "";
    return value;
  });
  const [guided, guide] = useState(!original && !recipeTemplate);
  const [estimate, setEstimate] = useState(() => defaultEstimate(data.costDefaults));
  const [draft, setDraft] = useState(initial);
  const [step, setStep] = useState(0);
  const [scale, setScale] = useState(() => initialScale(Number(initial.portions)));
  const [toggled, setToggled] = useState<Set<Line>>(() => new Set());
  const people = Number(draft.portions);
  const proposal = useMemo(() =>
    cake && step === 0 && draft.lines.length && scale.people !== people &&
    /^\d+$/.test(draft.portions.trim()) && people >= 1 && people <= 10000
      ? scaleCake(draft.lines, scale, people, toggled)
      : undefined,
    [cake, step, draft.lines, draft.portions, scale, people, toggled],
  );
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
  const [adjusting, adjust] = useState(false);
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
    return issue?.key === key ? issue.message : undefined;
  }
  const [busy, setBusy] = useState(false);
  const [dialog, show] = useState<SomaDialogSpec | null>(null);
  const [adding, add] = useState(false);
  const [extra, append] = useState<Offer[]>([]);
  const supplies = useMemo(
    () => [...extra, ...data.offers.filter((o) => !extra.some((x) => x.id === o.id))],
    [data.offers, extra],
  );
  const offers = useMemo(() => {
    const index = new Map(supplies.map((o) => [o.id, o]));
    // Mantener el identificador del ingrediente de la receta al simular el precio actual.
    for (const [id, current] of Object.entries(data.stock.versions ?? {})) {
      const stored = index.get(id);
      const reference = index.get(current);
      if (stored && reference) index.set(id, { ...stored, cents: reference.cents });
    }
    return index;
  }, [supplies, data.stock.versions]);
  const current = useMemo(() => currentIds(supplies), [supplies]);
  const editingOffer = line && !line.part ? line.id : undefined;
  const options = useMemo(
    () =>
      supplies
        .filter((o) => current.has(o.id) || o.id === editingOffer)
        .map((o) => ({ key: o.id, label: o.name + " " + o.supplier + " " + o.size + " " + o.unit })),
    [supplies, current, editingOffer],
  );
  const selected = line && !line.part ? offers.get(line.id) : undefined;
  const existingIndex = selected && line?.index === draft.lines.length
    ? draft.lines.findIndex((item) => "offer" in item &&
        stockId(data.stock, item.offer) === stockId(data.stock, selected.id))
    : -1;
  const previousAmounts = useMemo(() => {
    if (!selected) return [];
    const values = new Set<number>();
    for (const recipe of data.recipes) {
      for (const item of recipe.ingredients) {
        if (item.unit === selected.unit && stockId(data.stock, item.id) === stockId(data.stock, selected.id)) {
          values.add(item.quantity);
          if (values.size === 3) return [...values];
        }
      }
    }
    return [...values];
  }, [data.recipes, data.stock, selected]);
  const selectedPart = line?.part ? line.id : undefined;
  const partRecipe = selectedPart ? data.recipes.find((r) => r.id === selectedPart) : undefined;
  const subOptions = useMemo(
    () => (selectedPart !== undefined ? recipeChoices(data.recipes, selectedPart, original?.family) : []),
    [data.recipes, selectedPart, original?.family],
  );
  const counts = draft.lines.filter((i) => "offer" in i).length;
  const compound = counts < draft.lines.length;
  const [skipUtilities, skip] = useState(false);
  const recoveryKey = "recipe-" + data.shop.id + "-" + (original?.id ?? (recipeTemplate ? "copy-"+recipeTemplate.id : cake ? "cake" : "new"));
  const userId = storageOwner(session);
  const request = useRef("");
  const cleared = useRef(false);
  const [loaded, ready] = useState(false);
  const [restored, recovered] = useState(false);
  const [diskError, warn] = useState("");
  const committed = useRef(data.recipes);
  function clearDraft() {
    cleared.current = true;
    void writeText(userId, recoveryKey, null).catch(() => warn("No se pudo borrar el borrador local."));
  }
  useEffect(() => {
    let live = true;
    void readText(userId, recoveryKey, true)
      .then((raw) => {
        if (!live || !raw) return;
        const prior = JSON.parse(raw) as {
          draft: Draft;
          photo?: string;
          request: string;
          removePhoto: boolean;
          guided: boolean;
          estimate: typeof estimate;
          skipUtilities: boolean;
          adjusting: boolean;
          people: number;
          basis: (Basis | null)[];
        };
        if (!prior.request || !Array.isArray(prior.draft?.lines) || !Array.isArray(prior.draft.stages))
          throw Error();
        if (committed.current.some((recipe) => recipe.requestId === prior.request)) {
          void writeText(userId, recoveryKey, null).catch(() => {});
          warn("La última receta ya está guardada. Puedes verla en Recetas.");
          return;
        }
        request.current = prior.request;
        setDraft(prior.draft);
        setPhoto(prior.photo);
        remove(prior.removePhoto);
        guide(prior.guided);
        setEstimate(prior.estimate);
        skip(prior.skipUtilities);
        adjust(prior.adjusting);
        const restoredScale = initialScale(prior.people);
        const basis = new Map(restoredScale.basis);
        prior.draft.lines.forEach((item, i) => {
          const value = prior.basis?.[i];
          if (value) basis.set(item, value);
        });
        setScale({ ...restoredScale, basis });
        recovered(true);
      })
      .catch(() => {
        if (live) warn("No se pudo recuperar el borrador de este teléfono.");
      })
      .finally(() => {
        if (live) {
          if (!request.current) request.current = requestId();
          ready(true);
        }
      });
    return () => {
      live = false;
    };
  }, [userId, recoveryKey]);
  const persist = useRef<() => void>(() => {});
  useEffect(() => {
    if (!loaded || (draft === initial && !photo && !removePhoto)) return;
    let written = false;
    persist.current = () => {
      if (cleared.current || written) return;
      written = true;
      const state = {
        request: request.current,
        draft,
        photo,
        removePhoto,
        guided,
        estimate,
        skipUtilities,
        adjusting,
        people: scale.people,
        basis: draft.lines.map((item) => scale.basis.get(item)),
      };
      void writeText(userId, recoveryKey, JSON.stringify(state)).catch(() =>
        warn("No se pudo guardar una copia en este teléfono."),
      );
    };
    const timer = setTimeout(() => persist.current(), 450);
    return () => clearTimeout(timer);
  }, [
    loaded,
    draft,
    initial,
    photo,
    removePhoto,
    guided,
    estimate,
    skipUtilities,
    adjusting,
    scale,
    userId,
    recoveryKey,
  ]);
  useEffect(() => () => persist.current(), []);
  const assemblyOnly = compound && guided && skipUtilities && !adjusting;
  const applied = assemblyOnly ? withoutUtilities(estimate) : estimate;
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
  function stop(exitAll = false) {
    if (line && !exitAll && !line.id && !line.quantity) return page(1);
    if (line && !exitAll)
      return ask(
        "¿Descartar esta edición?",
        "Los demás ingredientes se conservarán.",
        "Volver a ingredientes",
        () => page(1),
      );
    if (line?.id || draft !== initial || photo || removePhoto)
      return show({
        title:"¿Dejar la receta para después?",
        message: line?.id
          ? "Solo se guardarán los ingredientes que ya añadiste. Termina de editar este ingrediente para incluirlo."
          : "Podrás retomarla en este teléfono al abrir la misma opción de receta.",
        actions:[
          {label:"Conservar borrador",onPress:()=>{persist.current();close();}},
          {label:"Descartar cambios",tone:"danger",onPress:()=>{clearDraft();close();}},
          {label:"Seguir editando",tone:"cancel"},
        ],
      });
    close();
  }
  function start(index: number, part: boolean, role?: CakeRole) {
    const item = draft.lines[index];
    Keyboard.dismiss();
    fail("");
    edit({
      index,
      part,
      role: item && "recipe" in item ? item.role : role,
      id: item ? ("recipe" in item ? item.recipe : item.offer) : "",
      quantity: item ? String(item.quantity) : "",
      waste: item && "waste" in item ? String(item.waste) : "0",
    });
  }
  async function next(createProduct = false, keepAmounts = false, continueAdding = false) {
    if (busy) return;
    fail("");
    try {
      if (line) {
        if (!line.part && !selected) throw Error("Elige un ingrediente.");
        const entry = selected
          ? measureIngredient(line.id, selected.unit, line).entry
          : readLine(true, line.id, line.quantity, "0");
        const lines = [...draft.lines];
        lines[line.index] = "recipe" in entry && line.role ? { ...entry, role: line.role } : entry;
        ingredients(lines);
        update({ lines });
        if (continueAdding) start(lines.length, false);
        else page(1);
        return;
      }
      if (step === 0) {
        const { name } = basics(draft);
        if (recipeTemplate && name.toLowerCase() === recipeTemplate.name.trim().toLowerCase())
          throw new FieldIssue("name", "Escribe otro nombre para distinguir la copia de la receta original.");
        if (cake && scale.people !== people) {
          if (proposal && !keepAmounts) {
            if (proposal.error) throw new Error(proposal.error);
            update({ lines: proposal.lines });
            setScale(proposal.scale);
          } else {
            setScale(initialScale(people));
          }
        }
        setToggled(new Set());
      }
      if (step === 1) {
        ingredients(draft.lines);
        if (cake && !draft.lines.some(item => "recipe" in item && item.role === "base"))
          throw new Error("Elige la receta del bizcocho antes de continuar.");
      }
      if (step === 2) preparation(draft);
      if (step === 3) {
        if (guided) {
          const result = estimateCosts(applied, preparation(draft).active);
          const costs = {
            hourly: (result.hourly / 100).toFixed(2),
            extras: (result.extras / 100).toFixed(2),
          };
          times({ ...draft, ...costs });
          update(costs);
        } else times(draft);
      }
      if (step < 4) {
        page(step + 1);
        return;
      }
      setBusy(true);
      persist.current();
      const created = await api<{ id: string }>("business/recipes", session, {
        requestId:request.current,
        ...recipeBody(draft, original?.id),
        photo,
        removePhoto,
      });
      clearDraft();
      saved(createProduct ? { kind: "product", id: created.id } : undefined);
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
      waiting: "steps",
      hourly: "extras",
    };
    const text = key === "steps" || key === "name";
    return (
      <Field label={label} hint={hint} error={warning(key)}>
        <BusinessInput
          {...controls(key, next[key])}
          currency={key === "hourly" || key === "extras"}
          placeholder={key === "name" ? cake ? "Ej. Torta de vainilla y frutos rojos" : "Ej. Brownies" : undefined}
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
    if ("recipe" in item) return (item.role ? cakeRoles[item.role] + " · " : "") + recipeName(data.recipes, item.recipe) + " · " + portions(item.quantity);
    const o = offers.get(item.offer);
    return (
      (o?.name ?? "Insumo") +
      " · " +
      stockAmount(item.quantity, o?.unit ?? "") +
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
    <ItemIcon name={draft.name || recipeTemplate?.name || ""} size={68} />
  );
  const key = line ? "line-" + line.index : String(step);
  const opacity = useStepTransition(key);
  const hasDefaults = !!Object.keys(data.costDefaults?.values ?? {}).length;
  const activeMinutes = step === 3 ? preparation(draft).active : 0;
  const useDefaults =
    step === 3 &&
    guided &&
    !adjusting &&
    hasDefaults &&
    (!activeMinutes || !!(estimate.rate || estimate.goal));
  const usual = useDefaults ? estimateCosts(applied, activeMinutes) : null;
  const emptyList = step === 1 && !line && !draft.lines.length;
  const total = step === 4 ? times(draft) : null;
  const ingredientTotal = useMemo(
    () => (draft.lines.length ? draftCost(draft.lines, offers, { active: 0, hourly: 0, extras: 0 }) : null),
    [draft.lines, offers],
  );
  const services = total && guided ? serviceBreakdown(applied) : [];
  const omitted = guided && !assemblyOnly ? excludedServices(applied) : "";
  const preview = useRecipeReview(session, total && compound ? draft : undefined, original?.id);
  const combined = preview.review;
  const estimateBatch = combined ? { ...combined, cents: combined.cost } : total && draftCost(draft.lines, offers, total);
  const breakdown = combined ?? total;
  if (adding)
    return supply((offer) => {
      add(false);
      if (!offer) return;
      append((list) => [offer, ...list]);
      edit({ index: draft.lines.length, part: false, id: offer.id, quantity: "", waste: "0" });
      fail("");
    });
  if(!loaded)return <Sheet visible title="Receta" onClose={close}><Text style={s.small}>Buscando borrador…</Text></Sheet>;
  return (
    <Sheet
      visible
      fullHeight
      pageKey={key}
      title={original ? "Editar receta" : recipeTemplate ? "Copiar receta" : cake ? "Torta por encargo" : "Nueva receta"}
      subtitle={step ? draft.name : data.shop.name}
      onClose={() => stop(true)}
      onBack={line ? () => stop() : step > 0 ? () => page(step - 1) : undefined}
      busy={busy}
    >
      {!!diskError && <Text style={s.small}>{diskError}</Text>}
      {restored && step===0 && <Text style={s.label}>Recuperamos tu borrador. Revisa los datos antes de guardarlo.</Text>}
      <Animated.View style={{ opacity, gap: 8 }}>
        <View style={s.row}>
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[s.title, { flex: 1 }]}>
            {line ? (line.role ? cakeRoles[line.role] : line.part ? "Preparación guardada" : "Ingrediente") : titles[step]}
          </Text>
          <Eyebrow>
            {step + 1} de {titles.length}
          </Eyebrow>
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
          <Text style={s.text}>
            {recipeTemplate
              ? "Dale otro nombre a tu versión de «" + recipeTemplate.name + "». La receta original y sus productos se conservarán."
              : cake
              ? "Arma una torta con tus recetas guardadas. Podrás volver a vender esta combinación. El nombre del cliente y la dedicatoria se añaden al pedido."
              : data.activity === "preparations"
              ? "Si una torta alcanza para 12 personas, escribe 12. Después puedes venderla entera o por porciones. Si haces 24 galletas, escribe 24 aunque las vendas en cajas."
              : "Una tanda es lo que preparas de una sola vez. Si horneas 12 brownies, escribe 12 aunque luego los vendas en cajas."}
          </Text>
          <View style={s.row}>
            {cover}
            <View style={{ flex: 1 }}>{field("name", cake ? "Nombre de la torta" : "Nombre de la receta")}</View>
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
          {cake && <Chips
            items={["8", "12", "16", "18", "24"].map(key => ({key, label: portions(Number(key))}))}
            selected={draft.portions}
            onPick={portions => update({portions})}
          />}
          {field("portions", cake ? "¿Para cuántas personas?" : "¿Cuántas porciones salen?",
            cake ? "Una persona equivale a una porción." : undefined)}
          {proposal && (
            <CakeScaleReview
              from={scale.people}
              plan={proposal}
              offers={offers}
              recipes={data.recipes}
              toggle={(item) => {
                setToggled((prior) => {
                  const next = new Set(prior);
                  if (next.has(item)) next.delete(item);
                  else next.add(item);
                  return next;
                });
                fail("");
              }}
            />
          )}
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
            {cake
              ? "Para " + portions(Number(draft.portions)) + ", elige las recetas que necesitas. Toca una selección para cambiarla o quitarla."
              : draft.lines.length
              ? "Toca un ingrediente para cambiar la cantidad o quitarlo."
              : "Agrega lo que necesitas para una tanda de " + portions(Number(draft.portions)) + "."}
          </Text>
          {cake && draft.lines.length - counts < 20 && (
            <View>
              {(Object.keys(cakeRoles) as CakeRole[]).map(role => {
                const used = draft.lines.some(item => "recipe" in item && item.role === role);
                if (used && role !== "extra") return null;
                return <PurchaseRow key={role}
                  icon={role === "base" ? "restaurant-outline" : "add-circle-outline"}
                  title={used ? "Añadir otro adicional" : cakeRoles[role]}
                  hint={role === "base" && !used ? "Elige una receta guardada" : "Opcional"}
                  onPress={() => start(draft.lines.length, true, role)}
                />;
              })}
            </View>
          )}
          {ingredientTotal && (
            <Text accessibilityLiveRegion="polite" style={s.label}>
              Ingredientes · {money(ingredientTotal.cents)} para {portions(Number(draft.portions))}
            </Text>
          )}
          {counts < 80 &&
            (emptyList && !cake ? (
              <PrimaryButton
                label={supplies.length ? "Elegir ingrediente" : "Registrar mi primer ingrediente"}
                onPress={() => (supplies.length ? start(draft.lines.length, false) : add(true))}
              />
            ) : (
              <GhostButton
                label={cake ? "Añadir insumo o adorno con costo" : "Añadir otro ingrediente"}
                onPress={() => (supplies.length ? start(draft.lines.length, false) : add(true))}
              />
            ))}
          {!!extra.length && (
            <Text style={s.small}>
              Los ingredientes nuevos ya están guardados aunque salgas de la receta.
            </Text>
          )}
          {!cake && draft.lines.length - counts < 20 && data.recipes.some((r) => r.family !== original?.family) && (
            <GhostButton
              label="Añadir una receta guardada"
              onPress={() => start(draft.lines.length, true)}
            />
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
          {!line.part && !line.id && (
            <GhostButton label="Registrar ingrediente nuevo" onPress={() => add(true)} />
          )}
          <Choice
            initiallyOpen={!line.id}
            hint={line.part ? "Buscar receta" : "Buscar ingrediente o proveedor"}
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
                            {money(o.cents)} por {stockAmount(o.size, o.unit)}
                          </Text>
                          {o.size !== (o.unit === "u" ? 1 : 1000) && (
                            <Text style={s.label}>{unitPrice(o)}</Text>
                          )}
                        </View>
                      </View>
                    );
                  }
            }
            items={line.part ? subOptions : options}
            selected={line.id}
            onPick={(id) => {
              if (line.part && line.id !== id) {
                edit({ ...line, id, quantity: "" });
                fail("");
                return;
              }
              const incompatible = selected && selected.unit !== offers.get(id)?.unit;
              edit(
                incompatible
                  ? { id, index: line.index, part: false, waste: "0", quantity: "" }
                  : { ...line, id },
              );
              fail("");
            }}
          />
          {existingIndex >= 0 && (
            <>
              <Text style={s.text}>Ya incluiste este ingrediente. Si lo añades otra vez, ambas cantidades sumarán al costo.</Text>
              {!line.quantity && !line.before && (
                <GhostButton label="Editar la cantidad anterior" onPress={() => start(existingIndex, false)} />
              )}
            </>
          )}
          {selected && (
            <IngredientAmount
              line={line}
              offer={selected}
              previous={previousAmounts}
              controls={controls}
              report={setIssue}
              issue={issue}
              change={(patch) => {
                edit({ ...line, ...patch });
                fail("");
              }}
            />
          )}
          {line.part && partRecipe && (
            <PartSize recipe={partRecipe} quantity={line.quantity} change={(quantity) => {
              edit({ ...line, quantity });
              fail("");
            }} />
          )}
          {line.part && !!line.id && (
            <Field label="¿Cuántas porciones usas en esta receta?" error={warning("quantity")}>
              <BusinessInput
                {...controls("quantity")}
                keyboardType="number-pad"
                accessibilityLabel="Cantidad necesaria"
                value={line.quantity}
                onChangeText={(quantity) => {
                  edit({ ...line, quantity });
                  fail("");
                }}
              />
            </Field>
          )}
        </>
      )}
      {step === 2 && (
        <>
          <Text style={s.text}>
            {compound
              ? "Anota solo el trabajo adicional, como montar y decorar la torta. SOMA sumará el tiempo de las recetas que elegiste."
              : "Amasar y decorar cuentan como trabajo. El tiempo de horno o enfriado cuenta como espera si puedes hacer otra cosa."}
          </Text>
          {!draft.stages.length && (
            <>
              {field("active", "¿Cuántos minutos trabajas?")}
              {field(
                "waiting",
                "¿Cuántos minutos esperas?",
                "Ejemplo: 30 min de horno y 15 min de enfriado suman 45 min.",
              )}
            </>
          )}
          <StageEditor
            draft={draft}
            update={update}
            confirmRemove={(i, action) =>
              ask(
                "¿Quitar el paso " + (i + 1) + "?",
                "Se eliminarán su instrucción y sus minutos.",
                "Quitar",
                action,
              )
            }
          />
          {field("steps", "Notas (opcional)")}
        </>
      )}
      {step === 3 && (
        <>
          {compound && (
            <Text style={s.small}>
              Las recetas guardadas ya incluyen sus propios gastos. Revisa si necesitas añadir servicios por el montaje.
            </Text>
          )}
          {usual ? (
            <>
              <Eyebrow>Con tus costos habituales</Eyebrow>
              <Text style={s.title}>{money(usual.labor + usual.extras)} por tanda</Text>
              <Text style={s.text}>
                Trabajo · {activeMinutes} min a {money(usual.hourly)}/h · {money(usual.labor)}
              </Text>
              <Text style={s.text}>Servicios y otros gastos · {money(usual.extras)}</Text>
              <Text style={s.small}>
                En el siguiente paso sumamos los ingredientes. El empaque se añade al crear el producto.
              </Text>
              {!!omitted && <Text style={s.label}>Sin incluir {omitted}.</Text>}
              {compound && !!(estimate.monthlyLight || estimate.bill || estimate.water || estimate.refill) && (
                <GhostButton
                  label={assemblyOnly ? "Volver a sumar los servicios" : "No sumar luz, agua ni gas al montaje"}
                  onPress={() => skip(!skipUtilities)}
                />
              )}
              <GhostButton
                label="Ajustar solo para esta receta"
                onPress={() => {
                  setEstimate(applied);
                  adjust(true);
                }}
              />
            </>
          ) : (
            <>
              {hasDefaults && (
                <Text style={s.small}>
                  {guided
                    ? "Los cambios solo se aplican a esta receta."
                    : "Puedes usar tus costos habituales con la ayuda de cálculo."}
                </Text>
              )}
              <GhostButton
                label={
                  guided
                    ? "Ya conozco mis costos · Ingresar valores"
                    : "Ayúdame a calcular mi hora y los servicios"
                }
                onPress={() => {
                  guide(!guided);
                  fail("");
                }}
              />
              {guided ? (
                <CostGuide
                  previousRate={original?.hourly ?? data.recipes.find((r) => r.hourly > 0)?.hourly}
                  active={preparation(draft).active}
                  portions={Number(draft.portions)}
                  value={estimate}
                  change={(v) => {
                    adjust(true);
                    setEstimate(v);
                    fail("");
                  }}
                />
              ) : (
                <>
                  {field("hourly", "Valor de tu hora (USD)", "Con 0 dejas fuera tu tiempo.")}
                  {field("extras", "Luz, agua, gas y otros gastos por tanda (USD)")}
                </>
              )}
            </>
          )}
        </>
      )}
      {total && (
        <>
          <Card>
            <View style={s.row}>
              {cover}
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.title}>{portions(Number(draft.portions))}</Text>
                {breakdown && (!compound || combined) && (
                  <Text style={s.text}>{breakdown.active + breakdown.waiting} min por tanda</Text>
                )}
              </View>
            </View>
            {compound && !combined && (
              preview.error ? (
                <>
                  <FormError text={preview.error} />
                  <GhostButton label="Volver a calcular la tanda" onPress={preview.retry} />
                </>
              ) : <Text accessibilityLiveRegion="polite" style={s.text}>Sumando las preparaciones…</Text>
            )}
            {estimateBatch && (
              <>
                <Eyebrow>Costo de la tanda sin empaque</Eyebrow>
                <Text style={s.title}>{money(estimateBatch.cents)}</Text>
                <Text style={s.text}>
                  {money(Math.ceil(estimateBatch.cents / Number(draft.portions)))} por porción para cubrir
                  estos costos si vendes toda la tanda. Aún falta sumar tu ganancia.
                </Text>
              </>
            )}
            <View style={s.divider} />
            {breakdown && (!compound || combined) && [
              ...(estimateBatch
                ? [
                    ["Ingredientes", money(estimateBatch.materials)],
                    ["Trabajo · " + breakdown.active + " min", money(estimateBatch.labor)],
                  ]
                : [["Trabajo", total.active + " min a " + money(total.hourly) + "/h"]]),
              ["Espera", breakdown.waiting + " min"],
              ["Servicios y otros gastos", money(breakdown.extras)],
            ].map(([label, value]) => (
              <View key={label} style={[s.row, { flexWrap: "wrap", justifyContent: "space-between" }]}>
                <Text style={s.text}>{label}</Text>
                <Text style={s.label}>{value}</Text>
              </View>
            ))}
            {!!services.length && (
              <Details label={compound ? "Gastos de este paso adicional" : "Cómo se repartieron los gastos"}>
                {services.map(({ label, cents, batches }) => (
                  <View key={label} style={[s.row, { flexWrap: "wrap", justifyContent: "space-between" }]}>
                    <Text style={s.text}>
                      {label}
                      {batches ? " · " + batches + (batches === "1" ? " tanda" : " tandas") : ""}
                    </Text>
                    <Text style={s.label}>{cents < 0.5 ? "Menos de $0,01" : money(Math.round(cents))}</Text>
                  </View>
                ))}
                {services.some((row) => !Number.isInteger(row.cents)) && (
                  <Text style={s.small}>
                    Los importes se muestran redondeados. SOMA suma las fracciones de centavo antes de
                    redondear el total.
                  </Text>
                )}
              </Details>
            )}
            {!!total.active && !total.hourly && (
              <Text style={s.label}>{compound ? "El tiempo de montaje quedó fuera del costo." : "Tu tiempo de trabajo quedó fuera del costo."}</Text>
            )}
            {!!omitted && (
              <Text style={s.label}>
                Sin incluir {omitted}{compound ? " en el montaje" : ""}. Revisa si falta algún gasto antes de fijar el precio.
              </Text>
            )}
            {assemblyOnly && (
              <Text style={s.small}>Luz, agua y gas se cuentan solo en las preparaciones guardadas que los incluyen.</Text>
            )}
            {!guided && !total.extras && (
              <Text style={s.label}>{compound ? "Sin gastos adicionales de montaje." : "No has sumado gastos de servicios."}</Text>
            )}
            {cake && (
              <View style={{ gap: 5 }}>
                <Text style={s.label}>Composición de la torta</Text>
                {draft.lines.map((item, i) => <Text style={s.text} key={i}>{describe(item)}</Text>)}
              </View>
            )}
            {combined && <PartSummary parts={combined.parts} />}
          </Card>
          {compound && <GhostButton label="Ajustar preparaciones" disabled={busy} onPress={() => page(1)} />}
          <GhostButton label="Ajustar mis costos" disabled={busy} onPress={() => page(3)} />
          <Details label="Ver ingredientes y tiempos">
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
            <GhostButton label="Corregir tiempos" disabled={busy} onPress={() => page(2)} />
            <GhostButton label="Corregir ingredientes" disabled={busy} onPress={() => page(1)} />
          </Details>
        </>
      )}
      {!!error && <FormError text={error} />}
      {!emptyList && !(line && !line.id) && (
        <PrimaryButton
          busy={busy}
          disabled={!!proposal?.error}
          label={
            proposal ? "Aplicar cantidades y revisar" : line
              ? line.part
                ? "Usar en mi receta"
                : "Aceptar ingrediente"
              : step === 4
                ? original
                  ? "Guardar versión " + (original.revision + 1)
                  : "Guardar y crear producto"
                : step === 3
                  ? "Revisar receta"
                  : step === 2
                    ? "Calcular mis costos"
                    : ([draft.lines.length ? "Revisar ingredientes" : "Añadir ingredientes", "Indicar tiempos"][step] ?? "Continuar")
          }
          onPress={() => next(step === 4 && !original)}
        />
      )}
      {line && !line.part && !!line.id && line.index === draft.lines.length && counts < 79 && (
        <GhostButton label="Aceptar y añadir otro" disabled={busy} onPress={() => next(false, false, true)} />
      )}
      {proposal && (
        <GhostButton label="Conservar las cantidades actuales" disabled={busy} onPress={() => next(false, true)} />
      )}
      {step === 4 && !original && (
        <GhostButton label="Guardar solo la receta" disabled={busy} onPress={() => next()} />
      )}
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
          label={line ? (line.id ? "Cancelar edición" : "Volver a la receta") : "Anterior"}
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
