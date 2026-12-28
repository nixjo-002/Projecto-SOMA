import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import type { MobileReceipt } from "./receipts";
import { adminFeedback } from "./adminFeedback";
import { PaymentBreakdown } from "./PaymentBreakdown";
import { readText, writeText } from "../offline/files";
import { requestId } from "../member/finance/input";
import { paymentKey, checkedPayment, type PaymentAttempt, type PaymentResult } from "./paymentAttempt";
import { receiptImage } from "./receiptImage";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { useState, useRef, useEffect } from "react";
import { View, Text, StyleSheet, Image, Keyboard, Modal } from "react-native";
import { api, ApiError, type Session } from "../api";
import Tap from "../components/Tap";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, display } from "../brand";
import {
  Field,
  FormError,
  GhostButton,
  MoneyBox,
  Note,
  PrimaryButton,
  Sheet,
  TextBox,
} from "../member/finance/kit";
import { money, shortDay } from "../member/format";
import { SavingsPayment } from "./SavingsPayment";
import { cents, quickAmount, paymentDistribution, savingsLines, type PaymentInfo } from "./paymentPlan";
const dollars = (n: number) => money(n / 100);
type Props = {
  session?: Session;
  slug?: string;
  member: string;
  initial?: string;
  demo?: PaymentInfo;
  context?: MobileReceipt;
  onClose: () => void;
  onDone: (id?: string, totalCents?: number) => void;
  onSessionEnd?: () => void;
  onAdvanced?: (intake?: string) => void;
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
      setPhoto(asset.uri);
    } catch {
      fail("No se pudo abrir la imagen. Intenta con otra foto.");
    } finally {
      setPicking(false);
    }
  }
  const [image, show] = useState("");
  const lock = useRef(false);
  const lines = data?.lines ?? [];
  const [opened, setOpened] = useState<string[]>([]);
  const plan = paymentDistribution(data, member, total, edits);
  const { values, sections } = plan;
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
    if (id === selected) return;
    select(id);
    show("");
    imageFailure(false);
    write("");
    edit(null);
    fail("");
  };
  const [savings, setSavingsMode] = useState(false);
  const eligible = data?.savings ? savingsLines(data) : [];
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
  const reviewButton = <PrimaryButton label="Revisar distribución" disabled={!ready}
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
          <Note>El socio no tiene cargos pendientes.</Note>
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
                      {shortDay(l.day)}
                      {l.day > data.today ? " · Anticipo" : ""}
                    </Text>
                    {l.cents > l.base && (
                      <Text style={s.caption}>Incluye {dollars(l.cents - l.base)} de multa</Text>
                    )}
                  </View>
                  <Text style={s.name}>{dollars(l.cents)}</Text>
                </View>
              ))}
                  <Text style={s.caption}>Saldo estimado del ciclo · {dollars(section.balance)}</Text>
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
              onPress={() => (locked ? onClose() : review(false))}
            />
          </>
        ) : (
          <>
            {allowSavings && <GhostButton label="Pagar con ahorro" onPress={() => setSavingsMode(true)} />}
            {!selected && (
              <View style={s.card}>
                <Text style={s.name}>Foto del comprobante · Opcional</Text>
                {photo ? (
                  <>
                    <Image source={{ uri: photo }} style={{ width: "100%", height: 200 }} resizeMode="contain" />
                    <GhostButton
                      label="Quitar foto"
                      onPress={() => {
                        setPhoto("");
                        fail("");
                      }}
                    />
                  </>
                ) : (
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <GhostButton disabled={picking} label="Tomar foto" onPress={() => void pick(true)} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <GhostButton disabled={picking} label="Galería" onPress={() => void pick(false)} />
                    </View>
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
                    <GhostButton
                      key={r.id}
                      label={`${selected === r.id ? "✓ " : ""}${r.bank || ("Comprobante " + (i + 1))} · ${r.amount === null ? "Verificar" : dollars(r.amount)}${r.reference ? " · " + r.reference : ""}`}
                      onPress={() => { if (selected !== r.id) leave(() => choose(r.id), "Cambiar comprobante"); }}
                    />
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
            {receipt?.amount == null && <Field
              label="Dinero recibido"
              hint={
                receipt && receipt.amount === null ? "Comprueba el valor en la imagen y escríbelo." : undefined
              }
            >
              <MoneyBox value={text} onChange={write} />
            </Field>}
            <View style={s.card}>
              <Text style={s.name}>
                {!total
                  ? "Distribución"
                  : plan.invalid
                    ? "Revisa los importes"
                    : plan.left === 0
                      ? "Todo distribuido"
                      : plan.left > 0
                        ? `Falta asignar ${dollars(plan.left)}`
                        : `Exceso de ${dollars(-plan.left)}`}
              </Text>
              <Text style={s.caption}>
                Primero se cubren los vencimientos más antiguos. Cada abono cubre el cargo y después su multa.
              </Text>
              {edits && <GhostButton label="Restablecer sugerencia" onPress={() => ask({ title: "¿Restablecer la sugerencia?", message: "Se reemplazará el reparto manual por los cargos exigibles del remitente.", actions: [{ label: "Restablecer", onPress: () => edit(null) }, { label: "Cancelar", tone: "cancel" }] })} />}
              {sections.length > 1 && <Note>El resto queda sin asignar hasta que elijas los cargos de cada familiar.</Note>}
              {sections.map((section, index) => {
                const expanded = future.includes(section.id);
                const open = !index || opened.includes(section.id);
                return (
                  <View key={section.id} style={{ gap: 10 }}>
                    {sections.length > 1 && (
                      <Tap accessibilityRole={index ? "button" : "text"} accessibilityState={{ expanded: open }}
                        disabled={!index} style={[s.line, { minHeight: 46 }]}
                        onPress={() => setOpened(open ? opened.filter(id => id !== section.id) : [...opened, section.id])}>
                        <View style={{ flex: 1 }}>
                          <Text style={s.name}>{section.name}</Text>
                          <Text style={s.caption}>{index ? "Familiar" : "Remitente"}</Text>
                        </View>
                        <Text style={s.name}>{dollars(section.subtotal)}</Text>
                        {!!index && <Ionicons name={open ? "chevron-up" : "chevron-down"} color={brand.forest} size={18} />}
                      </Tap>
                    )}
                    {open && !section.lines.some(l => l.day <= data.today || expanded) &&
                      <Text style={s.caption}>Sin cargos exigibles hoy.</Text>}
                    {open && section.lines
                      .filter((l) => l.day <= data.today || expanded)
                      .map((l) => {
                        const value = values[l.id] ?? "";
                        const assigned = cents(value);
                        const target = quickAmount(l, value, plan.left);
                        const add = target > assigned;
                        return <View key={l.id}>
                        <View style={s.line}>
                          <View style={{ flex: 1, gap: 3 }}>
                            <Text style={s.name}>{l.label}</Text>
                            <Text style={s.caption}>
                              {shortDay(l.day)} · {dollars(l.base + l.fine)}
                              {l.day > data.today ? " · Futuro" : ""}
                            </Text>
                            {l.fine > 0 && <Text style={s.caption}>Incluye {dollars(l.fine)} de multa</Text>}
                          </View>
                          <TextBox
                            accessibilityLabel={section.name + " · " + l.label + " " + l.day}
                            style={{ width: 110, textAlign: "right" }}
                            value={values[l.id] ?? ""}
                            keyboardType="decimal-pad"
                            selectTextOnFocus
                            placeholder="0.00"
                            onChangeText={(v) => edit({ ...values, [l.id]: v })}
                          />
                        </View>
                        {assigned > l.base + l.fine && <Text style={{ color: "#9B3E20" }}>Máximo {dollars(l.base + l.fine)}</Text>}
                        {(add || !!value) && <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 12 }}>
                          {add && <Tap accessibilityRole="button" accessibilityLabel={section.name + " · " + l.label + " · añadir " + dollars(target - assigned)}
                            style={s.quick} onPress={() => {
                              Keyboard.dismiss();
                              edit({ ...values, [l.id]: (target / 100).toFixed(2) });
                            }}>
                            <Text style={s.name}>Añadir {dollars(target - assigned)}</Text>
                          </Tap>}
                          {!!value && <Tap accessibilityRole="button" accessibilityLabel={section.name + " · quitar abono de " + l.label}
                            style={s.quick} onPress={() => edit({ ...values, [l.id]: "" })}>
                            <Text style={s.caption}>Quitar</Text>
                          </Tap>}
                        </View>}
                        </View>;
                      })}
                    {open && section.lines.some(l => l.day > data.today) &&
                      <GhostButton label={expanded ? "Ocultar cargos futuros" : "Mostrar cargos futuros"}
                        onPress={() => expand(expanded ? future.filter(id => id !== section.id) : [...future, section.id])} />}
                  </View>
                );
              })}
              {plan.priority && <FormError text="Cubre primero lo vencido y lo de hoy del remitente." />}

            </View>
            {!receipt && reviewButton}
            {props.onAdvanced && <GhostButton label="Otras opciones de pago" onPress={() => leave(() => props.onAdvanced?.(selected), "Abrir otras opciones")} />}
          </>
        ))}
    </Sheet>
  );
}
const s = StyleSheet.create({
  imageButton: { width: 44, minHeight: 44, justifyContent: "center", alignItems: "center" },
  summary: { flexDirection: "row", paddingHorizontal: 18, paddingVertical: 8, backgroundColor: "#E6F2EA", gap: 6 },
  quick: { minHeight: 44, paddingHorizontal: 10, justifyContent: "center", backgroundColor: "#EEF5EF", borderRadius: 12, marginTop: 4 },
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
