import { PaymentOptions } from "./PaymentOptions";
import { FineReceipt } from "../member/FineReceipt";
import { receiptImage } from "./receiptImage";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import type { MobileReceipt } from "./receipts";
import { adminFeedback } from "./adminFeedback";
import { PaymentBreakdown } from "./PaymentBreakdown";
import { readText, writeText } from "../offline/files";
import { CashAmount } from "./CashAmount";
import { requestId } from "../member/finance/input";
import { paymentKey, checkedPayment, type PaymentAttempt, type PaymentResult } from "./paymentAttempt";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { useMemo, useState, useRef, useEffect, useEffectEvent } from "react";
import { View, Text, StyleSheet, Image, Keyboard, Modal } from "react-native";
import { api, ApiError, type Session } from "../api";
import Tap from "../components/Tap";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, display } from "../brand";
import {
  Field,
  FormError,
  GhostButton,
  Note,
  PrimaryButton,
  Sheet,
} from "../member/finance/kit";
import { money, shortDay, periodName } from "../member/format";
import { SavingsPayment } from "./SavingsPayment";
import { dueBreakdown, initialPhotoSource, type PaymentSource, paymentWindow, periodBalances, cents, fillDue, lineError, quickAmount, paymentDistribution, savingsLines, type PaymentInfo } from "./paymentPlan";
const dollars = (n: number) => money(n / 100);
type Props = {
  session?: Session;
  slug?: string;
  member: string;
  period?: string;
  source?: PaymentSource;
  initial?: string;
  demo?: PaymentInfo;
  context?: MobileReceipt;
  onClose: () => void;
  onDone: (id?: string, totalCents?: number) => void;
  onSessionEnd?: () => void;
  onSavingsDone?: (amount?: number) => void;
};
export function ManualPayment(props: Props) {
  const { session, slug, member, initial, demo, onClose } = props;
  const path = `manage/groups/${slug}/payment/${member}`;
  const [data, load] = useState<PaymentInfo | undefined>(demo);
  const [attempt, setAttempt] = useState<PaymentAttempt | null>(null);
  const [resolution, resolve] = useState("");
  const [error, fail] = useState("");
  const [end] = useState(() => props.onSessionEnd);
  useEffect(() => {
    if (!session) return;
    let active = true;
    api<PaymentInfo>(path, session)
      .then(async (value) => {
        if (!value.groupId) throw new Error("Actualiza la conexión con SOMA antes de cobrar.");
        const raw = await readText(session.user.id, paymentKey(value.groupId, member), true);
        if (!active) return;
        setAttempt(raw === null ? null : JSON.parse(raw));
        load(value);
      })
      .catch((e) => {
        if (!active) return;
        if (e instanceof ApiError && e.status === 401) end?.();
        else fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [path, session, member, end]);
  const [selected, select] = useState(initial);
  const receipt = data?.receipts.find((r) => r.id === selected);
  const [text, write] = useState("");
  const amount = receipt?.amount != null ? (receipt.amount / 100).toFixed(2) : text;
  const total = cents(amount);
  const [edits, edit] = useState<Record<string, string> | null>(null);
  const [undo, saveUndo] = useState<{ values: typeof edits; id: string } | null>(null);
  const change = (next: typeof edits) => {
    saveUndo(null);
    edit(next);
  };
  const [editingLine, setEditingLine] = useState("");
  const [future, expand] = useState<string[]>([]);
  const [zoom, enlarge] = useState(false);
  const [reload, retry] = useState(0);
  const [imageFailed, imageFailure] = useState(false);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const [confirm, review] = useState(false);
  const [busy, wait] = useState(false);
  const [locked, block] = useState(false);
  const [photo, setPhoto] = useState("");
  const [picking, setPicking] = useState(false);
  const scanId = useRef(0);
  const [scan, setScan] = useState<number | "reading" | "failed" | null>(null);
  function resetScan() {
    scanId.current++;
    setScan(null);
  }
  async function readAmount() {
    if (!session || scan === "reading" || (!photo && !selected)) return;
    const id = ++scanId.current;
    setScan("reading");
    try {
      const payload = photo ? { imageBase64: await new File(photo).base64() } : { intakeId: selected };
      if (id !== scanId.current) return;
      const { cents: value } = await api<{ cents: number | null }>(path + "/ocr", session, payload);
      if (id === scanId.current) {
        setScan(value && Number.isSafeInteger(value) && value > 0 ? value : "failed");
      }
    } catch (e) {
      if (id !== scanId.current) return;
      if (e instanceof ApiError && e.status === 401) end?.();
      setScan("failed");
    }
  }
  async function pick(camera: boolean) {
    if (picking || busy || selected) return;
    Keyboard.dismiss();
    setPicking(true);
    fail("");
    try {
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        fail("Permite el acceso a la cámara o selecciona una foto de la galería.");
        return;
      }
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["images"],
        quality: 0.82,
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      };
      const result = camera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      const asset = result.assets[0];
      const file = new File(asset.uri);
      if (!file.exists || !file.size || file.size > 5242880 || asset.width * asset.height > 50000000) {
        fail("Elige una foto de hasta 5 MB y 50 megapíxeles.");
        return;
      }
      resetScan();
      setPhoto(asset.uri);
    } catch {
      fail("No se pudo abrir la imagen. Intenta con otra foto.");
    } finally {
      setPicking(false);
    }
  }
  const launched = useRef(false);
  const openPicker = useEffectEvent((camera: boolean) => void pick(camera));
  useEffect(() => {
    const source = initialPhotoSource(props.source, data, !!attempt, !!selected);
    if (!source || launched.current || !session) return;
    launched.current = true;
    openPicker(source === "camera");
  }, [props.source, data, attempt, selected, session]);
  const [image, show] = useState("");
  const lock = useRef(false);
  const lines = data?.lines ?? [];
  const due = useMemo(() => dueBreakdown(data?.lines ?? [], data?.today ?? ""), [data]);
  const [opened, setOpened] = useState<string[]>([member]);
  const plan = useMemo(() => paymentDistribution(data, member, total, edits), [data, member, total, edits]);
  const { values, sections } = plan;
  const preview = (section: typeof sections[number]) => !section.invalid && !plan.duplicate &&
    periodBalances(section.lines, values).map(m => (
      <Text key={m.period} style={s.name} accessibilityLiveRegion="polite">
        {periodName(m.period)} · {m.remaining ? "Quedarán " + dollars(m.remaining) + " por pagar" : "Pago completo"}
      </Text>
    ));
  const ready =
    plan.valid &&
    !picking &&
    !attempt && !locked &&
    !(selected && photo) &&
    (!selected || (!!receipt && (!session || image === selected)));
  const submit = async () => {
    if (!ready || !confirm || lock.current) return;
    lock.current = true;
    wait(true);
    let pending: PaymentAttempt | undefined;
    try {
      if (session) {
        if (!data?.groupId) throw new Error("Falta verificar el grupo.");
        const imageBase64 = photo ? await new File(photo).base64() : undefined;
        const key = paymentKey(data.groupId, member);
        const next = { id: requestId(), total, intakeId: selected };
        await writeText(session.user.id, key, JSON.stringify(next));
        pending = next;
        const result = await api<{ voucherId: string }>(path, session, {
          total,
          intakeId: selected,
          imageBase64, attemptId: next.id,
          familyHead: plan.familyHead,
          items: plan.items.map(({ id, cents, base, fine, owner }) => ({ id, cents, base, fine, owner })),
        });
        if (!result.voucherId) throw Error();
        await writeText(session.user.id, key, null);
        adminFeedback("apply");
      }
      props.onDone(selected, total);
    } catch (e) {
      block(true);
      if (pending) setAttempt(pending);
      if (e instanceof ApiError && e.status === 401) end?.();
      else if (!pending) fail("No se pudo preparar el pago en el celular. No se envió.");
      else fail(e instanceof ApiError && e.status > 0 && e.status < 500
        ? e.message : "Se perdió la respuesta. Comprueba el registro antes de continuar.");
    } finally {
      wait(false);
    }
  };
  const checking = useRef(false);
  async function check() {
    if (!session || !attempt || !data?.groupId || checking.current) return;
    checking.current = true;
    wait(true);
    try {
      const result = await api<PaymentResult>(`${path}/check/${attempt.id}`, session, {});
      const status = checkedPayment(result, attempt);
      await writeText(session.user.id, paymentKey(data.groupId, member), null);
      fail("");
      if (status === "applied") {
        adminFeedback("apply");
        props.onDone(attempt.intakeId, attempt.total);
      }
      else resolve(status === "closed"
        ? "El intento quedó cerrado sin registrar el pago. Vuelve a abrir la ficha para revisar los saldos."
        : "Este pago fue anulado. Revisa el historial antes de continuar.");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end?.();
      else fail(e instanceof Error ? e.message : "No se pudo comprobar el registro.");
    } finally {
      checking.current = false;
      wait(false);
    }
  }
  const choose = (id?: string) => {
    resetScan();
    if (id === selected) return;
    setEditingLine("");
    select(id);
    show("");
    imageFailure(false);
    write("");
    change(null);
    setOpened([member]);
    expand([]);
    fail("");
  };
  const [options, showOptions] = useState(false);
  const [savings, setSavingsMode] = useState(false);
  const eligible = useMemo(() => data?.savings ? savingsLines(data) : [], [data]);
  const allowSavings = !initial && !selected && !photo && !text && !locked && !picking &&
    !!props.onSavingsDone && !!session && !!eligible.length && data?.savings?.people.some(person => person.id === member);
  if (attempt) {
    return (
      <Sheet visible busy={busy} onClose={onClose} title="Comprobar pago" subtitle={data?.name ?? ""}>
        <Note>{dollars(attempt.total)} · {slug} · Intento {attempt.id}</Note>
        {!!attempt.intakeId && <Note>Comprobante {attempt.intakeId}</Note>}
        {!!error && <FormError text={error} />}
        {resolution ? <Note>{resolution}</Note> : (
          <>
            <Note>La consulta no vuelve a cobrar. Si el pago aún no llegó al servidor, se cerrará el intento sin aplicarlo.</Note>
            <PrimaryButton label="Comprobar registro" busy={busy} onPress={check} />
          </>
        )}
        <GhostButton label="Cerrar" disabled={busy} onPress={onClose} />
      </Sheet>
    );
  }
  if (savings && session && data?.savings && props.onSavingsDone) {
    const finish = props.onSavingsDone;
    return <SavingsPayment session={session} member={member} lines={eligible} people={data.savings.people}
      today={data.today} path={path} back={() => setSavingsMode(false)} close={() => finish()} done={finish} end={end} />;
  }
  if (options && session && slug && data) {
    return <PaymentOptions session={session} slug={slug} data={data} path={path} receipt={receipt} draft={text}
      back={() => showOptions(false)} end={end} refresh={props.onSavingsDone ?? onClose} done={props.onDone} />;
  }
  const context = selected && selected === props.context?.id ? props.context : undefined;
  const source = receipt && session ? receiptImage(session, `manage/groups/${slug}/review/${receipt.id}/image`) : undefined;
  const leave = (action: () => void, label: string) => {
    if (!edits && !text && !photo) return action();
    Keyboard.dismiss();
    ask({
      title: "¿Dejar este reparto?",
      message: "Se perderán los cambios sin registrar. El dinero no se aplicará.",
      actions: [{ label, tone: "danger", onPress: action }, { label: "Seguir editando", tone: "cancel" }],
    });
  };
  const close = () => {
    if (locked) onClose();
    else if (confirm) review(false);
    else leave(onClose, "Descartar cambios");
  };
  const editMode = data && (!selected || receipt) && (lines.length || data.family?.people.length) && !confirm;
  const difference = plan.left < 0 ? "Exceso" : "Faltan";
  const reviewLabel = !receipt || ready ? "Revisar distribución"
    : imageFailed ? "Recarga la foto para continuar"
    : !total ? "Ingresa el monto recibido"
    : plan.duplicate || (plan.shared && !plan.linked) ? "Vuelve a consultar los saldos"
    : plan.invalid ? "Corrige los importes marcados"
    : plan.priority ? "Completa primero al remitente"
    : plan.left > 0 ? "Por repartir · " + dollars(plan.left)
    : plan.left < 0 ? "Retira " + dollars(-plan.left) + " del reparto"
    : "Verificando la foto…";
  const reviewButton = <PrimaryButton label={reviewLabel} disabled={!ready}
    onPress={() => { Keyboard.dismiss(); review(true); }} />;
  return (
    <Sheet
      visible
      fullHeight
      busy={busy || picking}
      onClose={close}
      page={confirm ? "review" : "edit"}
      pinned={editMode && receipt ? (
        <View style={s.summary}>
          {([["Recibido", total], ["Asignado", total - plan.left], [difference, Math.abs(plan.left)]] as const).map(([label, value]) =>
            <View key={label} style={{ flex: 1 }}>
              <Text style={s.caption}>{label}</Text>
              <Text style={[s.name, label === difference && plan.left !== 0 && { color: "#9B3E20" }]}>{dollars(value)}</Text>
            </View>)}
          {source && <Tap accessibilityRole="button" accessibilityLabel="Consultar foto y mensaje" style={s.imageButton}
            onPress={() => { Keyboard.dismiss(); enlarge(true); }}>
            <Ionicons name="image-outline" size={23} color={brand.forest} />
          </Tap>}
        </View>
      ) : null}
      footer={editMode && receipt ? <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>{reviewButton}</View> : null}
      title={confirm ? plan.shared ? "Confirmar pago familiar" : "Confirmar pago" : "Registrar pago"}
      subtitle={(session ? "" : "Demostración · ") + (data?.name ?? "Consultando saldos…")}
    >
      <SomaDialog spec={dialog} onClose={() => ask(null)} />
      {zoom && source && <Modal visible transparent onRequestClose={() => enlarge(false)}>
        <Tap accessibilityRole="button" accessibilityLabel="Cerrar foto" onPress={() => enlarge(false)}
          style={{ flex: 1, backgroundColor: "#101A16", padding: 16, justifyContent: "center" }}>
          <Image source={source} style={{ height: "85%", width: "100%" }} resizeMode="contain" />
          {!!context?.caption && <Text numberOfLines={2} style={{ textAlign: "center", color: "white" }}>{context.caption}</Text>}
          <Text style={{ textAlign: "center", color: "white" }}>Toca para volver al reparto</Text>
        </Tap>
      </Modal>}
      {!!error && <FormError text={error} />}
      {context?.group && <Text style={s.name}>{context.group.name}</Text>}
      {!!context?.caption && <Text selectable style={s.caption}>Mensaje · {context.caption}</Text>}
      {data &&
        (selected && !receipt ? (
          <Note>El comprobante ya no está pendiente. Actualiza la bandeja.</Note>
        ) : !lines.length && !data.family?.people.length ? (
          <>
            <Note>El socio no tiene cargos pendientes.</Note>
            {!initial && data.deposits && data.receipts.map(r =>
              <GhostButton key={r.id} label={[r.bank || "Comprobante", r.reference, r.amount == null ? "" : dollars(r.amount)].filter(Boolean).join(" · ")}
                onPress={() => choose(r.id)} />)}
          </>
        ) : confirm ? (
          <>
            <View style={s.card}>
              <Text style={s.caption}>
                {receipt
                  ? [receipt.bank, receipt.reference].filter(Boolean).join(" · ") || "Comprobante vinculado"
                  : photo
                    ? "Foto adjunta"
                    : "Sin comprobante"}
              </Text>
              {!!photo && (
                <Image source={{ uri: photo }} resizeMode="contain" style={{ width: "100%", height: 160 }} />
              )}
              <Text style={s.total}>{dollars(total)}</Text>
              <Text style={s.caption}>Pago de {data.name}</Text>
              {sections.filter(section => section.items.length).map(section => (
                <View key={section.id} style={{ gap: 10 }}>
                  {plan.shared && <Text style={s.name}>{section.name} · {dollars(section.subtotal)}</Text>}
                  <PaymentBreakdown entries={section.items.map(l => ({
                    id: l.id, type: l.type, amount: l.cents, fine: Math.max(0, l.cents - l.base),
                  }))} />
                  {section.items.map((l) => (
                <View key={l.id} style={s.line}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.name}>{l.label}</Text>
                    <Text style={s.caption}>
                      {periodName(l.period)} · {l.day < data.today ? "Venció" : "Vence"} el {shortDay(l.day)}
                      {l.day > data.today ? " · Anticipo" : ""}
                    </Text>
                    {l.cents > l.base && <Text style={s.caption}>
                      {dollars(l.base)} + {dollars(l.cents - l.base)} de multa
                    </Text>}
                  </View>
                  <Text style={s.name}>{dollars(l.cents)}</Text>
                </View>
              ))}
                  {preview(section)}
                </View>
              ))}
            </View>
            <Note>
              {!session
                ? "Esta simulación no registra dinero."
                : receipt
                  ? "Se vinculará el comprobante y se avisará al socio."
                  : photo
                    ? "La foto se guardará como respaldo de este pago. Verifica el monto y la referencia antes de confirmar."
                    : "Se registrará el pago sin adjuntar un comprobante."}
            </Note>
            <PrimaryButton
              label={session ? "Confirmar y registrar" : "Confirmar simulación"}
              disabled={!ready || busy}
              busy={busy}
              onPress={submit}
            />
            <GhostButton
              label={locked ? "Cerrar" : "Modificar distribución"}
              disabled={busy}
              onPress={() => { if (locked) onClose(); else { show(""); review(false); } }}
            />
          </>
        ) : (
          <>
            {!selected && (
              <View style={s.card}>
                <Text style={s.name}>Foto del comprobante · Opcional</Text>
                {photo ? (
                  <>
                    <Image source={{ uri: photo }} style={{ width: "100%", height: 200 }} resizeMode="contain" />
                    <GhostButton
                      label="Quitar foto"
                      onPress={() => {
                        resetScan();
                        setPhoto("");
                        fail("");
                      }}
                    />
                  </>
                ) : (
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    {(["camera-outline", "images-outline"] as const).map(icon => (
                      <Tap key={icon} accessibilityRole="button" disabled={picking}
                        onPress={() => void pick(icon === "camera-outline")} style={s.source}>
                        <Ionicons name={icon} color={brand.forest} size={21} />
                        <Text style={[s.name, { color: brand.forest, flexShrink: 1, textAlign: "center" }]}>
                          {icon === "camera-outline" ? "Tomar foto" : "Galería"}
                        </Text>
                      </Tap>
                    ))}
                  </View>
                )}
              </View>
            )}
            {!photo && data.receipts.length > 0 && (
              <View style={s.card}>
                {!initial && <Text style={s.name}>Comprobantes pendientes</Text>}
                {initial && receipt && <Text style={s.name}>{[receipt.bank, receipt.reference].filter(Boolean).join(" · ") || "Comprobante de WhatsApp"}</Text>}
                {!initial && data.receipts
                  .map((r, i) => (
                    <Tap key={r.id} accessibilityRole="button" accessibilityState={{ selected: selected === r.id }}
                      onPress={() => { if (selected !== r.id) leave(() => choose(r.id), "Cambiar comprobante"); }} style={s.receipt}>
                      <Ionicons name={selected === r.id ? "checkmark-circle" : "document-text-outline"} size={22} color={brand.forest} />
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text style={s.name}>{r.bank || (initial ? "Comprobante elegido" : "Comprobante " + (i + 1))}</Text>
                        {!!r.reference && <Text style={s.caption}>{r.reference}</Text>}
                        <Text style={s.caption}>{r.amount === null ? "Monto por verificar" : dollars(r.amount)}</Text>
                      </View>
                      {selected !== r.id && <Ionicons name="chevron-forward" size={18} color={brand.muted} />}
                    </Tap>
                  ))}
                {receipt && (
                  <>
                    {source && (imageFailed ? (
                      <GhostButton label="No se abrió la foto · Recargar foto" onPress={() => {
                        imageFailure(false);
                        retry(v => v + 1);
                      }} />
                    ) : (
                      <Tap accessibilityRole="button" accessibilityLabel="Ampliar comprobante"
                        onPress={() => { Keyboard.dismiss(); enlarge(true); }}>
                        <Image key={receipt.id + reload} source={source}
                          style={{ height: 128, width: "100%" }} resizeMode="contain"
                          onLoad={() => show(receipt.id)}
                          onError={() => { show(""); imageFailure(true); }}
                        />
                        <Text style={[s.caption, { textAlign: "center" }]}>Ampliar foto</Text>
                      </Tap>
                    ))}
                    {!initial && <GhostButton label="Quitar comprobante" onPress={() => leave(() => choose(), "Quitar comprobante")} />}
                  </>
                )}
              </View>
            )}
            {due.total > 0 && <View style={s.due}>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>Pendiente hasta hoy</Text>
                {due.fines > 0 && <Text style={s.caption}>Incluye {dollars(due.fines)} de multa</Text>}
              </View>
              <Text style={s.dueTotal}>{dollars(due.total)}</Text>
            </View>}
            {receipt?.amount == null && <Field
              label="Dinero recibido"
              hint={
                receipt && receipt.amount === null && (!session || image === selected) ? "Comprueba el valor en la imagen y escríbelo." : undefined
              }
            >
              {!!session && !text && (!!photo || (!!receipt && image === selected)) && (
                scan === "reading" ? <Text accessibilityLiveRegion="polite" style={s.caption}>Leyendo el monto…</Text>
                  : scan === "failed" ? <Text accessibilityLiveRegion="polite" style={s.caption}>No pude verificarlo. Escribe el monto de la foto.</Text>
                  : typeof scan === "number" ? (
                    <GhostButton label={"Usar " + dollars(scan) + " de la foto"} onPress={() => {
                      saveUndo(null);
                      write((scan / 100).toFixed(2));
                    }} />
                  ) : <GhostButton label="Leer monto de la foto" onPress={() => void readAmount()} />
              )}
              <CashAmount label="Dinero recibido" invalid={!!text && !total} value={text} onChange={v => { saveUndo(null); write(v); }} />
              {!!text && !total && <Text style={s.warning}>Escribe un monto positivo con hasta dos decimales.</Text>}
            </Field>}
            <View style={s.card}>
              <Text style={s.name}>
                {!total
                  ? "Cargos pendientes"
                  : plan.invalid
                    ? "Revisa los importes"
                    : plan.left === 0
                      ? "Todo distribuido"
                      : plan.left > 0
                        ? `Falta asignar ${dollars(plan.left)}`
                        : `Exceso de ${dollars(-plan.left)}`}
              </Text>
              {!edits && total > 0 && plan.items.length > 0 && (
                <Text style={s.caption}>Se priorizan los cargos vencidos y los de hoy.</Text>
              )}
              {edits && <GhostButton label="Restablecer sugerencia" onPress={() => ask({ title: "¿Restablecer la sugerencia?", message: "Se reemplazará el reparto manual por los cargos exigibles del remitente.", actions: [{ label: "Restablecer", onPress: () => change(null) }, { label: "Cancelar", tone: "cancel" }] })} />}
              {plan.duplicate && <FormError text="Hay cargos repetidos. Cierra y vuelve a abrir el comprobante antes de continuar." />}
              {sections.length > 1 && !plan.linked && <FormError text="No se pudo verificar el vínculo familiar. Actualiza los datos antes de repartir." />}
              {sections.length > 1 && plan.left > 0 && <Text style={s.caption}>
                {sections[0].due ? "Completa lo exigible del remitente antes de repartir a la familia."
                  : "Elige a quién abonar. Los anticipos se asignan uno por uno."}
              </Text>}
              {sections.map((section, index) => {
                const expanded = future.includes(section.id);
                const window = paymentWindow(section.lines, data.today, index === 0 ? props.period : undefined);
                const visible = expanded ? section.lines : window.visible;
                const open = sections.length === 1 || opened.includes(section.id);
                const hasFutureError = section.invalid && section.lines.some(line =>
                  line.day > data.today && line.period !== window.focus && lineError(line, values[line.id] ?? ""));
                const fill = !plan.invalid && (!index || (plan.linked && !sections[0].due))
                  ? Math.min(plan.left, section.due) : 0;
                const showFill = fill > 0 && (sections.length > 1 || section.lines.length > 1);
                return (
                  <View key={section.id} style={{ gap: 10 }}>
                    {sections.length > 1 && (
                      <Tap accessibilityRole="button" accessibilityState={{ expanded: open }}
                        style={[s.line, { minHeight: 46 }]}
                        onPress={() => setOpened(open ? opened.filter(id => id !== section.id) : [...opened, section.id])}>
                        <View style={{ flex: 1 }}>
                          <Text style={s.name}>{section.name}</Text>
                          <Text style={s.caption}>{index ? "Familiar" : "Remitente"} · {section.due ? "Faltan " + dollars(section.due) + " hasta hoy" : "Cubierto hasta hoy"}</Text>
                          {section.advance > 0 && <Text style={s.caption}>Anticipo incluido · {dollars(section.advance)}</Text>}
                          {section.invalid && <Text style={s.warning}>Revisa los importes de esta persona.</Text>}
                        </View>
                        <Text style={s.name}>{dollars(section.subtotal)}</Text>
                        <Ionicons name={open ? "chevron-up" : "chevron-down"} color={brand.forest} size={18} />
                      </Tap>
                    )}
                    {showFill && <Tap accessibilityRole="button"
                      accessibilityLabel={"Abonar " + dollars(fill) + " a " + section.name + " en cargos hasta hoy"}
                      style={s.fillDue}
                      onPress={() => {
                        const next = fillDue(plan, section.id);
                        if (!next) return;
                        Keyboard.dismiss();
                        saveUndo({ values: edits, id: section.id });
                        edit(next);
                      }}>
                      <Text style={s.fillText}>Abonar {dollars(fill)} · hasta hoy</Text>
                    </Tap>}
                    {undo?.id === section.id && <GhostButton label="Deshacer último abono"
                      onPress={() => change(undo.values)} />}
                    {open && !visible.length && <Text style={s.caption}>
                      {window.focus ? "Sin saldo pendiente en " + periodName(window.focus) + "." : "Sin cargos exigibles hoy."}
                    </Text>}
                    {open && visible.some(l => l.day > data.today) && plan.left > 0 && !plan.invalid &&
                      <Text style={s.caption}>Elige un cargo para abonar por adelantado.</Text>}
                    {open && visible.map((l) => {
                        const value = values[l.id] ?? "";
                        const assigned = cents(value);
                        const target = quickAmount(l, value, plan.left);
                        const problem = lineError(l, value);
                        const add = !problem && target > assigned && (!index || (plan.linked && !sections[0].due));
                        const editing = editingLine === l.id;
                        const description = section.name + " · " + l.label + " · " + periodName(l.period);
                        return <View key={l.id}>
                          <View style={s.line}>
                            <View style={{ flex: 1, gap: 3 }}>
                              <Text style={s.name}>{l.label}</Text>
                              <Text style={s.caption}>{dollars(l.base)} · {l.day < data.today ? "Venció" : "Vence"} el {shortDay(l.day)}</Text>
                              {l.day.slice(0, 7) !== l.period &&
                                <Text style={s.caption}>{periodName(l.period)}</Text>}
                            </View>
                            {editing ? null : assigned > 0 || problem ? (
                              <Tap accessibilityRole="button" accessibilityLabel={description + " · Editar " + value}
                                style={s.quick} onPress={() => setEditingLine(l.id)}>
                                {!problem && <Text style={s.caption}>Asignado</Text>}
                                <Text style={problem ? s.warning : s.name}>{problem ? "Corregir" : dollars(assigned)}</Text>
                              </Tap>
                            ) : add ? (
                              <Tap accessibilityRole="button" accessibilityLabel={description + " · Añadir " + dollars(target)}
                                style={s.quick} onPress={() => {
                                  Keyboard.dismiss();
                                  setEditingLine("");
                                  change({ ...values, [l.id]: (target / 100).toFixed(2) });
                                }}>
                                <Text style={s.fillText}>+ {dollars(target)}</Text>
                              </Tap>
                            ) : null}
                            <Tap accessibilityRole="button" style={s.imageButton}
                              accessibilityLabel={description + (editing ? " · Listo" : " · Escribir importe")}
                              onPress={() => {
                                if (editing) Keyboard.dismiss();
                                setEditingLine(editing ? "" : l.id);
                              }}>
                              <Ionicons name={editing ? "checkmark" : "pencil-outline"} size={19} color={brand.forest} />
                            </Tap>
                          </View>
                          {l.fine > 0 && <FineReceipt pending fine={l.fine / 100} base={l.base / 100} />}
                          {editing && <CashAmount label={description + " · Importe"} value={value} invalid={!!problem}
                            onChange={v => change({ ...values, [l.id]: v })} onDone={() => setEditingLine("")} />}
                          {problem && <Text accessibilityRole="alert" style={s.warning}>
                            {problem === "limit" ? "Máximo " + dollars(l.base + l.fine) : "Usa un valor positivo con hasta dos decimales."}
                          </Text>}
                          {editing && !!value && <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 }}>
                            {add && <GhostButton label={"Añadir " + dollars(target - assigned)} onPress={() => {
                              Keyboard.dismiss();
                              setEditingLine("");
                              change({ ...values, [l.id]: (target / 100).toFixed(2) });
                            }} />}
                            <GhostButton label="Quitar" onPress={() => {
                              Keyboard.dismiss();
                              setEditingLine("");
                              change({ ...values, [l.id]: "" });
                            }} />
                          </View>}
                        </View>;
                      })}
                    {open && preview(section)}
                    {open && window.hasOther &&
                      <GhostButton label={expanded ? "Ocultar otros meses" : hasFutureError ? "Corregir cargos futuros" : "Ver otros meses"}
                        onPress={() => expand(expanded ? future.filter(id => id !== section.id) : [...future, section.id])} />}
                  </View>
                );
              })}
              {plan.priority && <FormError text="Cubre primero lo vencido y lo de hoy del remitente." />}

            </View>
            {!receipt && reviewButton}
            {allowSavings && <GhostButton label="Pagar con ahorro" onPress={() => setSavingsMode(true)} />}
          </>
        ))}
      {session && data && !confirm && !photo && !locked && !busy && !picking &&
        (receipt && data.deposits ? <GhostButton label="Guardar en ahorro" onPress={() => showOptions(true)} />
          : !selected && props.onSavingsDone && <GhostButton label="Historial de pagos con ahorro" onPress={() => showOptions(true)} />)}
    </Sheet>
  );
}
const s = StyleSheet.create({
  due: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: "#E6F2EA", borderRadius: 16 },
  dueTotal: { fontSize: 21, fontWeight: "800", color: brand.forest, fontVariant: ["tabular-nums"] },
  warning: { color: "#9B3E20", fontWeight: "600", fontSize: 14 },
  fillDue: { minHeight: 46, justifyContent: "center", alignItems: "center", paddingHorizontal: 12, backgroundColor: "#E6F2EA", borderRadius: 14 },
  fillText: { fontSize: 15, color: brand.forest, fontWeight: "700" },
  imageButton: { width: 44, minHeight: 44, justifyContent: "center", alignItems: "center" },
  summary: { flexDirection: "row", paddingHorizontal: 18, paddingVertical: 8, backgroundColor: "#E6F2EA", gap: 6 },
  quick: { minHeight: 44, paddingHorizontal: 10, justifyContent: "center", backgroundColor: "#EEF5EF", borderRadius: 12, marginTop: 4 },
  source: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48, padding: 8, borderRadius: 12, backgroundColor: brand.paper },
  receipt: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, minHeight: 52 },
  card: { gap: 10, padding: 15, borderRadius: 18, backgroundColor: "white" },
  total: { fontFamily: display, fontSize: 26, color: brand.forest },
  name: { fontSize: 15, fontWeight: "700", color: brand.ink },
  caption: { fontSize: 14, color: brand.muted },
  line: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    borderColor: brand.line,
    paddingTop: 10,
    gap: 8,
  },
});
