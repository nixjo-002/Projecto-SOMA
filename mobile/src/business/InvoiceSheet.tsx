import type { PurchaseReceipt } from "./receivedStock";
import { PurchaseRow } from "./PurchaseRow";
import { nextPending, entryLabel, stockAmount } from "./purchaseReview";
import { longDay } from "../member/format";
import { brand, space } from "../brand";
import { InvoiceVatReview } from "./InvoiceVatReview";
import { canDistribute, undoVat } from "./invoiceVat";
import { currentIds } from "./offerHistory";
import { useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { api, type Session } from "../api";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { useMovementDraft } from "../updateAccess";
import { todayEcuador } from "../member/finance/input";
import {
  DateField,
  Field,
  FormError,
  GhostButton,
  PrimaryButton,
  Segmented,
  Sheet,
} from "../member/finance/kit";
import { s } from "../member/ui";
import { BusinessInput } from "./BusinessInput";
import { Details } from "./Details";
import { Choice } from "./Browse";
import { money, type Workshop, type Offer } from "./model";
import { initialPayment, PurchasePaymentFields } from "./PurchasePaymentFields";
import {
  blankLine,
  checkHeader,
  invoiceBody,
  kilogramsToGrams,
  invoiceLine,
  parseText,
  parseXml,
  suggest,
  type Line,
  type Invoice,
} from "./invoice";

async function read(camera: boolean, session: Session) {
  let uri: string,
    xml = false;
  if (camera) {
    if (!(await ImagePicker.requestCameraPermissionsAsync()).granted)
      throw Error("Activa el permiso de cámara o elige un archivo.");
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.82 });
    if (result.canceled) return;
    uri = result.assets[0].uri;
  } else {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["application/xml", "text/xml", "application/pdf", "image/jpeg", "image/png"],
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    uri = asset.uri;
    xml = /\.xml$/i.test(asset.name) || !!asset.mimeType?.endsWith("/xml");
  }
  const file = new File(uri);
  if (file.size > (xml ? 1500000 : 6000000))
    throw Error("El máximo es 1,5 MB para XML y 6 MB para fotos o PDF.");
  if (xml) return parseXml(await file.text());
  const result = await api<{ text: string; layouts?: string[]; alternates?: string[] }>(
    "business/invoice-read",
    session,
    {
      file: await file.base64(),
    },
  );
  return parseText(result.text, result.layouts, result.alternates);
}

function input(
  label: string,
  value: string,
  change: (v: string) => void,
  kind?: "number-pad" | "decimal-pad",
) {
  return (
    <Field label={label}>
      <BusinessInput accessibilityLabel={label} value={value} onChangeText={change} keyboardType={kind} />
    </Field>
  );
}
const describe = (o: Offer) => o.name + " · " + stockAmount(o.size, o.unit) + " · " + o.supplier;
function Ingredient({
  line: l,
  change,
  data,
  doc,
  today,
}: {
  line: Line;
  change: (l: Line) => void;
  data: Workshop;
  doc: Invoice;
  today: string;
}) {
  const patch = (v: Partial<Line>) => change({ ...l, ...v });
  const reset = (v: Partial<Line>) => patch({ offer: "", name: "", remember: false, ...v });
  const aliases = data.stock.invoiceAliases ?? [];
  const available = useMemo(() => {
    const ids = currentIds(data.offers);
    for (const a of data.stock.invoiceAliases ?? []) if (a.ruc === doc.ruc) ids.add(a.offer);
    return data.offers.filter((o) => ids.has(o.id));
  }, [data, doc.ruc]);
  const hint = suggest(l, doc.ruc, aliases, available);
  const amount = entryLabel(l);
  const pick = (offer: string) => {
    const o = data.offers.find((i) => i.id === offer);
    patch({
      offer,
      name: o?.name ?? l.description,
      unit: o?.unit ?? l.unit,
      size: l.unit && o && o.unit !== l.unit ? "" : l.size,
      remember: false,
    });
  };
  const grams = kilogramsToGrams(l.fraction);
  const selected = data.offers.find((i) => i.id === l.offer);
  return (
    <>
      <Text style={s.title}>{l.description || "Nuevo ingrediente"}</Text>
      <Details
        label="Corregir descripción o código"
        initiallyOpen={!l.description || l.code.length > 25 || l.description.length > 300}
      >
        {!!l.raw && (
          <Text selectable style={s.small}>
            {l.raw}
          </Text>
        )}
        {input("Descripción de la factura", l.description, (description) => reset({ description }))}
        {input("Código del proveedor (opcional)", l.code, (code) => reset({ code }))}
      </Details>
      <Field label="¿Cómo se llama en tus recetas?">
        {hint && !l.offer && (
          <GhostButton
            label={(hint.known ? "Lo usaste antes · " : "Sugerencia · ") + describe(hint.offer)}
            onPress={() => pick(hint.offer.id)}
          />
        )}
        <Choice
          collapsedLabel={hint ? "Elegir otro o crear uno" : undefined}
          hint="Buscar en mis ingredientes"
          items={[
            { key: "new", label: "Crear ingrediente nuevo" },
            ...available.map((o) => ({ key: o.id, label: describe(o) + " · " + money(o.cents) })),
          ]}
          selected={l.offer}
          onPick={pick}
        />
      </Field>
      {l.offer === "new" && input("Nombre para tus recetas", l.name, (name) => patch({ name }))}
      <Details
        initiallyOpen={!amount || !!l.fraction}
        label={
          amount
            ? l.packs + " × " + stockAmount(Number(l.size), l.unit) + " · Entran " + amount
            : "Completar cantidad y presentación"
        }
      >
        {l.fraction && (
          <Text style={s.label}>
            La factura indica {l.fraction}. Comprueba la unidad. Si son kilos, registra un lote con el peso
            total en gramos.
          </Text>
        )}
        {grams && !l.packs && (!selected || selected.unit === "g") && (
          <GhostButton
            label={"Confirmo que son kilos · Usar " + grams + " g"}
            onPress={() => patch({ packs: "1", size: String(grams), unit: "g", remember: false })}
          />
        )}
        {input("¿Cuántos paquetes compraste?", l.packs, (packs) => patch({ packs }), "number-pad")}
        {!l.fraction && (
          <Text style={s.small}>Para dos bolsas de 1 kg, escribe 2 paquetes y 1000 g en cada uno.</Text>
        )}
        {selected && !l.size && (
          <GhostButton
            label={"Usar presentación de " + selected.size + " " + selected.unit}
            onPress={() => patch({ size: String(selected.size) })}
          />
        )}
        {input("Contenido de cada paquete", l.size, (size) => patch({ size, remember: false }), "number-pad")}
        <Segmented
          value={l.unit}
          options={[
            { value: "g", label: "Gramos" },
            { value: "ml", label: "ml" },
            { value: "u", label: "Unidades" },
          ]}
          onChange={(unit) =>
            selected && unit !== selected.unit ? reset({ unit }) : patch({ unit, remember: false })
          }
        />
      </Details>
      {selected && (selected.size !== Number(l.size) || selected.supplier !== doc.supplier) && (
        <Text style={s.label}>
          Cambió la presentación o el proveedor. Confirma solo si sirve para las mismas recetas de{" "}
          {selected.name}.
        </Text>
      )}
      {l.share ? (
        <>
          <Text style={s.label}>
            Base {money(l.share.net)} · IVA {l.share.rate}% · {money(l.share.tax)}
          </Text>
          <Text style={s.label}>Costo de la línea · ${l.total}</Text>
          <Text style={s.small}>Para modificar el importe, vuelve a Ingredientes y deshaz el reparto.</Text>
        </>
      ) : (
        input("Total de este ingrediente (USD)", l.total, (total) => patch({ total }), "decimal-pad")
      )}
      <Details label={l.expiry ? "Caduca el " + l.expiry : "Añadir caducidad del lote"}>
        <DateField
          today={today}
          min={today}
          optional
          value={l.expiry}
          onChange={(expiry) => patch({ expiry })}
        />
      </Details>
      <Field label="¿Sugerir este ingrediente la próxima vez con este proveedor?">
        <Segmented
          value={l.remember ? "yes" : "no"}
          options={[
            { value: "no", label: "Solo esta vez" },
            { value: "yes", label: "Recordar" },
          ]}
          onChange={(v) => patch({ remember: v === "yes" })}
        />
      </Field>
    </>
  );
}

type Props = { data: Workshop; session: Session; close: () => void; saved: (receipt:PurchaseReceipt) => void };
export function InvoiceSheet({ data, session, close, saved }: Props) {
  useMovementDraft(true);
  const today = todayEcuador();
  const [doc, set] = useState<Invoice>();
  const [edit, editing] = useState<{ index: number; line: Line; guided?: boolean; original: Line }>();
  const [step, move] = useState(0);
  const [payment, pay] = useState(initialPayment);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const go = (n: number) => {
    fail("");
    editing(undefined);
    move(n);
  };
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      await action();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  const load = (camera: boolean) =>
    void run(async () => {
      const d = await read(camera, session);
      if (d) {
        set(d);
        go(1);
      }
    });
  const leave = () => {
    if (busy) return;
    if (!doc) return close();
    if (edit && edit.original === edit.line) return go(2);
    ask({
      title: edit ? "¿Descartar cambios de esta línea?" : "¿Salir sin registrar la factura?",
      message: "Las existencias y la caja seguirán igual.",
      actions: [
        { label: "Seguir revisando", tone: "cancel" },
        { label: "Descartar", tone: "danger", onPress: () => (edit ? go(2) : close()) },
      ],
    });
  };
  const patch = (v: Partial<Invoice>) => {
    if (!doc) return;
    if (v.total !== undefined && doc.lines.some((l) => l.share)) {
      set({ ...undoVat(doc), ...v });
      return;
    }
    const reset = v.ruc !== undefined || v.supplier !== undefined;
    set({
      ...doc,
      ...v,
      lines: reset
        ? doc.lines.map((l) => ({
            ...l,
            approved: false,
            remember: false,
            ...(v.ruc !== undefined ? { offer: "", name: "" } : {}),
          }))
        : doc.lines,
    });
  };
  const applied = doc?.lines.some((l) => l.share);
  const pending = doc?.lines.filter((l) => !l.approved).length ?? 0;
  const sum =
    doc?.lines.reduce((n, l) => n + Math.round(Number(l.total.replace(",", ".")) * 100 || 0), 0) ?? 0;
  const total = Math.round(Number(doc?.total.replace(",", ".") ?? 0) * 100);
  const following = doc && edit?.guided ? nextPending(doc.lines, edit.index) : -1;
  const ready = doc && !pending && doc.lines.length > 0 && total === sum;
  const open = (index: number, fragment?: Line, guided = false) => {
    fail("");
    const line = fragment ?? doc?.lines[index] ?? blankLine();
    editing({ index, line, original: line, guided });
  };
  function next() {
    if (!doc) return;
    try {
      if (edit) {
        invoiceLine(edit.line);
        const lines = [...doc.lines];
        lines[edit.index] = { ...edit.line, approved: true };
        set({ ...doc, lines });
        if (following >= 0) open(following, lines[following], true);
        else go(2);
        return;
      }
      if (step === 1) {
        checkHeader(doc);
        if (doc.purchased > today || doc.issued > today)
          throw Error("La compra y la emisión deben ser de hoy o antes.");
        go(2);
        return;
      }
      if (step === 2) {
        if (canDistribute(doc))
          throw Error("Revisa el reparto de IVA al inicio de la lista o corrige los importes.");
        invoiceBody(doc, initialPayment, data.stock.version);
        go(3);
        return;
      }
      const body = invoiceBody(doc, payment, data.stock.version);
      if (body.due && body.due < doc.purchased)
        throw Error("El vencimiento debe ser igual o posterior a la compra.");
      ask({
        title: "¿Registrar la compra?",
        message:
          doc.supplier +
          " · " +
          doc.number +
          "\n" +
          (doc.lines.length === 1
            ? "Entrará un lote al inventario."
            : doc.lines.length + " lotes entrarán al inventario."),
        details: [
          { label: "Total", value: money(total) },
          { label: "Salida de caja · " + longDay(doc.purchased, today), value: money(body.paid) },
          {
            label: body.due ? "Por pagar hasta el " + longDay(body.due, today) : "Por pagar",
            value: money(total - body.paid),
          },
        ],
        actions: [
          { label: "Volver", tone: "cancel" },
          {
            label: "Registrar compra",
            tone: "primary",
            onPress: () =>
              void run(async () => {
                const receipt=await api<PurchaseReceipt>("business/invoice", session, body);
                saved(receipt);
                close();
              }),
          },
        ],
      });
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <>
      <Sheet
        visible
        fullHeight
        pageKey={edit ? "line" + edit.index : String(step)}
        busy={busy}
        onClose={leave}
        title={
          edit
            ? "Revisar ingrediente"
            : ["Importar factura", "Datos de compra", "Ingredientes", "Pago al proveedor"][step]
        }
        subtitle={
          edit
            ? edit.index === doc?.lines.length
              ? "Línea nueva"
              : "Línea " + (edit.index + 1) + " de " + doc?.lines.length
            : step
              ? "Paso " + step + " de 3"
              : data.shop.name
        }
      >
        {!doc ? (
          <>
            <Text style={s.text}>
              Usa el XML del SRI si lo tienes. También puedes fotografiar la factura completa, con buena luz y
              sin dobleces.
            </Text>
            <PrimaryButton label={busy ? "Leyendo…" : "Elegir XML, PDF o foto"} onPress={() => load(false)} />
            <GhostButton label="Tomar foto" onPress={() => load(true)} />
            <Text style={s.small}>
              El XML se lee en el teléfono. Para leer PDF y fotos se envía el archivo al servidor de SOMA.
              Podrás corregir todo antes de guardar.
            </Text>
          </>
        ) : (
          <>
            {!!doc.text && step !== 3 && !edit?.line.raw && (
              <Details label="Ver texto leído">
                <Text selectable style={s.small}>
                  {doc.text}
                </Text>
              </Details>
            )}
            {edit ? (
              <Ingredient
                data={data}
                today={today}
                line={edit.line}
                doc={doc}
                change={(line) => editing({ ...edit, line })}
              />
            ) : step === 1 ? (
              <>
                <Text style={s.text}>
                  Verifica los datos del vendedor. La fecha de compra determina cuándo se registra la salida
                  de caja.
                </Text>
                {doc.text && !doc.total && (
                  <Text style={s.label}>
                    No pudimos confirmar el total. Si continúa en otra página, usa el PDF completo o copia el
                    valor final.
                  </Text>
                )}
                {input("Proveedor", doc.supplier, (supplier) => patch({ supplier }))}
                {input("RUC del proveedor", doc.ruc, (ruc) => patch({ ruc }), "number-pad")}
                {input("Número de factura · 001-002-000000001", doc.number, (number) => patch({ number }))}
                <Field label="Emisión">
                  <DateField
                    today={today}
                    max={today}
                    value={doc.issued}
                    onChange={(issued) => patch({ issued })}
                  />
                </Field>
                <Field label="Compra">
                  <DateField
                    today={today}
                    max={today}
                    value={doc.purchased}
                    onChange={(purchased) => patch({ purchased })}
                  />
                </Field>
                {applied && <Text style={s.small}>Cambiar el total deshará el reparto de IVA.</Text>}
                {input("Total de la factura (USD)", doc.total, (total) => patch({ total }), "decimal-pad")}
                {doc.keyReview && (
                  <Text style={s.label}>
                    La lectura de la clave fue dudosa. Comprueba el número, el RUC y la clave con el original.
                  </Text>
                )}
                <Details
                  key={error.startsWith("La clave") ? "corregir" : "clave"}
                  label="Clave de acceso (opcional)"
                  initiallyOpen={doc.keyReview || error.startsWith("La clave")}
                >
                  {input(
                    "Clave de 49 dígitos",
                    doc.accessKey,
                    (accessKey) => patch({ accessKey }),
                    "number-pad",
                  )}
                </Details>
              </>
            ) : step === 2 ? (
              <>
                <View style={{ gap: space.small }}>
                  <Text accessibilityLiveRegion="polite" style={s.label}>
                    {doc.lines.length - pending} de {doc.lines.length} revisados · {money(sum)} de{" "}
                    {money(total)}
                  </Text>
                  {!!doc.lines.length && (
                    <View
                      accessible
                      accessibilityRole="progressbar"
                      accessibilityLabel="Ingredientes revisados"
                      accessibilityValue={{ min: 0, max: doc.lines.length, now: doc.lines.length - pending }}
                      style={{
                        backgroundColor: brand.inactive,
                        height: space.small,
                        borderRadius: space.small,
                        overflow: "hidden",
                      }}
                    >
                      <View
                        style={{
                          height: "100%",
                          backgroundColor: brand.forest,
                          width: (((doc.lines.length - pending) * 100) / doc.lines.length +
                            "%") as `${number}%`,
                        }}
                      />
                    </View>
                  )}
                </View>
                {!ready && (
                  <Text style={s.text}>
                    {!doc.lines.length
                      ? "No encontramos líneas completas. Añade cada ingrediente usando el texto leído."
                      : pending
                        ? "Usa los ingredientes de tus recetas para mantener juntas las existencias."
                        : "Comprueba los importes antes de continuar."}
                  </Text>
                )}
                {sum !== total && !canDistribute(doc) && (
                  <Text style={s.label}>
                    {sum < total ? "Faltan " : "Sobran "}
                    {money(Math.abs(total - sum))}. Revisa impuestos y descuentos.
                  </Text>
                )}
                <InvoiceVatReview
                  doc={doc}
                  change={(d) => {
                    fail("");
                    set(d);
                  }}
                />
                {ready ? (
                  <PrimaryButton label="Continuar al pago" onPress={next} />
                ) : pending > 0 && !canDistribute(doc) ? (
                  <PrimaryButton
                    label={
                      pending === doc.lines.length
                        ? "Empezar revisión"
                        : pending === 1
                          ? "Revisar último ingrediente"
                          : "Seguir revisando · " + pending + " pendientes"
                    }
                    onPress={() => open(nextPending(doc.lines), undefined, true)}
                  />
                ) : null}
                {doc.lines.map((l, i) => (
                  <View key={i}>
                    <PurchaseRow
                      icon={l.approved ? "checkmark-circle" : "ellipse-outline"}
                      approved={l.approved}
                      title={i + 1 + ". " + (l.approved ? l.name : l.description) + " · $" + l.total}
                      hint={
                        (l.approved
                          ? "Entran " + entryLabel(l)
                          : !l.packs
                            ? "Revisar cantidad"
                            : entryLabel(l) || "Revisar presentación") +
                        (l.share ? " · IVA " + money(l.share.tax) : "")
                      }
                      onPress={() => open(i)}
                    />
                    <View style={s.divider} />
                  </View>
                ))}
                {!applied &&
                  doc.lines.length < 80 &&
                  sum < total &&
                  !canDistribute(doc) &&
                  doc.fragments
                    ?.filter((f) => !doc.lines.some((l) => l.raw === f.raw))
                    .map((f, i) => (
                      <View key={i} style={{ gap: 4 }}>
                        <Text style={s.label}>¿Falta {f.description}?</Text>
                        <Text style={s.small}>
                          Lectura incompleta. Comprueba el nombre, la cantidad y el precio en la factura.
                        </Text>
                        <GhostButton
                          label="Completar línea"
                          onPress={() =>
                            open(doc.lines.length, blankLine(f.description, "", "", f.total, f.raw))
                          }
                        />
                      </View>
                    ))}
                {!applied &&
                  doc.lines.length < 80 &&
                  (doc.lines.length ? (
                    <GhostButton label="Añadir línea faltante" onPress={() => open(doc.lines.length)} />
                  ) : (
                    <PrimaryButton label="Añadir primer ingrediente" onPress={() => open(0)} />
                  ))}
              </>
            ) : (
              <>
                <Text style={s.title}>
                  {money(total)} · {doc.supplier}
                </Text>
                <Text style={s.text}>
                  {doc.number} · Compra del {longDay(doc.purchased, today)}
                </Text>
                <Details
                  label={"Entradas al inventario · " + doc.lines.length}
                  initiallyOpen={doc.lines.length <= 3}
                >
                  {doc.lines.map((l, i) => (
                    <View key={i} style={s.row}>
                      <Text style={[s.text, { flex: 1 }]}>{l.name}</Text>
                      <Text style={s.label}>+{entryLabel(l)}</Text>
                    </View>
                  ))}
                </Details>
                <PurchasePaymentFields
                  payment={payment}
                  change={pay}
                  today={today}
                  purchased={doc.purchased}
                  total={total}
                />
              </>
            )}
          </>
        )}
        <FormError text={error} />
        {doc && (
          <>
            {(edit || step !== 2) && (
              <PrimaryButton
                label={
                  edit
                    ? following >= 0
                      ? "Confirmar y seguir"
                      : "Confirmar ingrediente"
                    : ["", "Revisar ingredientes", "Continuar al pago", "Revisar compra"][step]
                }
                onPress={next}
              />
            )}
            {edit && !applied && edit.index < doc.lines.length && (
              <GhostButton
                label="Quitar línea"
                onPress={() =>
                  ask({
                    title: "¿Quitar esta línea?",
                    message: edit.line.description,
                    actions: [
                      { label: "Cancelar", tone: "cancel" },
                      {
                        label: "Quitar",
                        tone: "danger",
                        onPress: () => {
                          set({ ...doc, lines: doc.lines.filter((_, i) => i !== edit.index) });
                          go(2);
                        },
                      },
                    ],
                  })
                }
              />
            )}
            {(edit || step > 1) && (
              <GhostButton
                label={
                  edit
                    ? "Volver a la lista"
                    : step === 2
                      ? "Corregir datos de compra"
                      : "Volver a ingredientes"
                }
                onPress={() => (edit ? leave() : go(step - 1))}
              />
            )}
          </>
        )}
      </Sheet>
      <SomaDialog spec={dialog} onClose={() => ask(null)} />
    </>
  );
}
