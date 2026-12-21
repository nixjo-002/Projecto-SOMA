import { receiptImage } from "./receiptImage";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { useState, useRef, useEffect } from "react";
import { View, Text, StyleSheet, Image, Keyboard } from "react-native";
import { api, ApiError, type Session } from "../api";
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
import { allocation, cents, savingsLines, suggest, type PaymentInfo } from "./paymentPlan";
const dollars = (n: number) => money(n / 100);
type Props = {
  session?: Session;
  slug?: string;
  member: string;
  initial?: string;
  demo?: PaymentInfo;
  onClose: () => void;
  onDone: (id?: string) => void;
  onSessionEnd?: () => void;
  onAdvanced?: () => void;
  onSavingsDone?: (amount?: number) => void;
};
export function ManualPayment(props: Props) {
  const { session, slug, member, initial, demo, onClose } = props;
  const path = `manage/groups/${slug}/payment/${member}`;
  const [data, load] = useState<PaymentInfo | undefined>(demo);
  const [error, fail] = useState("");
  const [end] = useState(() => props.onSessionEnd);
  useEffect(() => {
    if (!session) return;
    let active = true;
    api<PaymentInfo>(path, session)
      .then((value) => {
        if (active) load(value);
      })
      .catch((e) => {
        if (!active) return;
        if (e instanceof ApiError && e.status === 401) end?.();
        else fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [path, session, end]);
  const [selected, select] = useState(initial);
  const receipt = data?.receipts.find((r) => r.id === selected);
  const [text, write] = useState("");
  const amount = receipt?.amount != null ? (receipt.amount / 100).toFixed(2) : text;
  const total = cents(amount);
  const [edits, edit] = useState<Record<string, string> | null>(null);
  const [future, expand] = useState(false);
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
  const values = edits ?? suggest(lines, data?.today ?? "", total);
  const plan = allocation(lines, total, values);
  const ready =
    plan.valid &&
    !picking &&
    !locked &&
    !(selected && photo) &&
    (!selected || (!!receipt && (!session || image === selected)));
  const submit = async () => {
    if (!ready || !confirm || lock.current) return;
    lock.current = true;
    wait(true);
    try {
      if (session) {
        const result = await api<{ voucherId: string }>(path, session, {
          total,
          intakeId: selected,
          imageBase64: photo ? await new File(photo).base64() : undefined,
          items: plan.items.map(({ id, cents, base, fine }) => ({ id, cents, base, fine })),
        });
        if (!result.voucherId) throw Error();
      }
      props.onDone(selected);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end?.();
      else {
        block(true);
        fail(
          e instanceof ApiError && e.status > 0 && e.status < 500
            ? e.message
            : "Pago sin confirmar. Consulta el historial antes de volver a intentarlo.",
        );
      }
    } finally {
      wait(false);
    }
  };
  const choose = (id?: string) => {
    if (id === selected) return;
    select(id);
    show("");
    write("");
    edit(null);
    fail("");
  };
  const [savings, setSavingsMode] = useState(false);
  const eligible = data?.savings ? savingsLines(data) : [];
  const allowSavings = !initial && !selected && !photo && !text && !locked && !picking &&
    !!props.onSavingsDone && !!session && !!eligible.length && data?.savings?.people.some(person => person.id === member);
  if (savings && session && data?.savings && props.onSavingsDone) {
    const finish = props.onSavingsDone;
    return <SavingsPayment session={session} member={member} lines={eligible} people={data.savings.people}
      today={data.today} path={path} back={() => setSavingsMode(false)} close={() => finish()} done={finish} end={end} />;
  }
  const hasFuture = lines.some((l) => l.day > (data?.today ?? ""));
  return (
    <Sheet
      visible
      fullHeight
      busy={busy || picking}
      onClose={onClose}
      title={confirm ? "Confirmar pago" : "Registrar pago"}
      subtitle={(session ? "" : "Demostración · ") + (data?.name ?? "Consultando saldos…")}
    >
      {!!error && <FormError text={error} />}
      {data &&
        (selected && !receipt ? (
          <Note>El comprobante ya no está pendiente. Actualiza la bandeja.</Note>
        ) : !lines.length ? (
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
              {plan.items.map((l) => (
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
              <Text style={s.name}>Saldo estimado del ciclo · {dollars(plan.balance)}</Text>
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
                <Text style={s.name}>Comprobantes pendientes</Text>
                {data.receipts
                  .filter((r) => !initial || r.id === initial)
                  .map((r, i) => (
                    <GhostButton
                      key={r.id}
                      label={`${selected === r.id ? "✓ " : ""}${r.bank || "Comprobante " + (i + 1)} · ${r.amount === null ? "Verificar" : dollars(r.amount)}${r.reference ? " · " + r.reference : ""}`}
                      onPress={() => choose(r.id)}
                    />
                  ))}
                {receipt && (
                  <>
                    {session && (
                      <Image
                        key={receipt.id}
                        source={receiptImage(session, `manage/groups/${slug}/review/${receipt.id}/image`)}
                        style={{ height: 220, width: "100%" }}
                        resizeMode="contain"
                        onLoad={() => show(receipt.id)}
                        onError={() => {
                          show("");
                          fail("No fue posible verificar la imagen.");
                        }}
                      />
                    )}
                    {!initial && <GhostButton label="Quitar comprobante" onPress={() => choose()} />}
                  </>
                )}
              </View>
            )}
            <Field
              label="Dinero recibido"
              hint={
                receipt && receipt.amount === null ? "Comprueba el valor en la imagen y escríbelo." : undefined
              }
            >
              {receipt?.amount != null ? (
                <Text style={s.total}>{dollars(total)}</Text>
              ) : (
                <MoneyBox
                  value={text}
                  onChange={(v) => {
                    write(v);
                    edit(null);
                  }}
                />
              )}
            </Field>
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
              {edits && <GhostButton label="Restablecer sugerencia" onPress={() => edit(null)} />}
              {lines
                .filter((l) => l.day <= data.today || future)
                .map((l) => (
                  <View style={s.line} key={l.id}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={s.name}>{l.label}</Text>
                      <Text style={s.caption}>
                        {shortDay(l.day)} · {dollars(l.base + l.fine)}
                        {l.day > data.today ? " · Futuro" : ""}
                      </Text>
                      {l.fine > 0 && <Text style={s.caption}>Incluye {dollars(l.fine)} de multa</Text>}
                    </View>
                    <TextBox
                      accessibilityLabel={l.label + " " + l.day}
                      style={{ width: 110, textAlign: "right" }}
                      value={values[l.id] ?? ""}
                      keyboardType="decimal-pad"
                      selectTextOnFocus
                      placeholder="0.00"
                      onChangeText={(v) => edit({ ...values, [l.id]: v })}
                    />
                  </View>
                ))}
              {hasFuture && !future && <GhostButton label="Mostrar cargos futuros" onPress={() => expand(true)} />}
            </View>
            <PrimaryButton
              label="Revisar distribución"
              disabled={!ready}
              onPress={() => {
                Keyboard.dismiss();
                review(true);
              }}
            />
            {props.onAdvanced && <GhostButton label="Otras opciones de pago" onPress={props.onAdvanced} />}
          </>
        ))}
    </Sheet>
  );
}
const s = StyleSheet.create({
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
