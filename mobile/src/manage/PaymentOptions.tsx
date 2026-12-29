import { useEffect, useRef, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { api, ApiError, type Session } from "../api";
import { brand } from "../brand";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { DateField, Field, FormError, GhostButton, Note, PrimaryButton, Sheet } from "../member/finance/kit";
import { money, shortDay } from "../member/format";
import { CashAmount } from "./CashAmount";
import { cents, depositChoices, type PaymentInfo } from "./paymentPlan";
import { receiptImage } from "./receiptImage";

type History = {
  notify: boolean;
  actions: { id: string; date: string; name: string; cents: number; undone?: boolean }[];
};
type Props = {
  session: Session;
  path: string;
  slug: string;
  data: PaymentInfo;
  receipt?: PaymentInfo["receipts"][number];
  draft: string;
  back: () => void;
  end?: () => void;
  refresh: () => void;
  done: (id: string, amount: number) => void;
};

export function PaymentOptions({ session, path, slug, data, receipt, draft, back, end, refresh, done }: Props) {
  const [history, setHistory] = useState<History>();
  const [error, fail] = useState("");
  const [message, inform] = useState("");
  const [busy, pending] = useState(false);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const [text, write] = useState(draft);
  const [day, change] = useState(receipt?.day?.slice(0, 10) || data.today);
  const [verified, verify] = useState(false);
  const [retry, reload] = useState(0);
  const lock = useRef(false);
  const total = receipt?.amount ?? cents(text);
  const choices = depositChoices(data.deposits, total, day);
  useEffect(() => {
    if (receipt) return;
    let active = true;
    api<History>(path + "/operations", session)
      .then((value) => {
        if (active) setHistory(value);
      })
      .catch((e) => {
        if (!active) return;
        if (e instanceof ApiError && e.status === 401) end?.();
        else fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [session, path, receipt, end, retry]);

  function confirm(
    kind: "extra" | "december" | "undo" | "notify",
    label: string,
    description: string,
    value = total,
    id?: string,
  ) {
    const undo = kind === "undo";
    ask({
      title: label,
      message: description,
      tone: undo ? "danger" : "forest",
      details: [
        { label: "Socio", value: data.name },
        { label: "Monto", value: money(value / 100), highlight: true },
      ],
      actions: [
        {
          label,
          tone: undo ? "danger" : "primary",
          onPress: async () => {
            if (lock.current) return;
            lock.current = true;
            pending(true);
            fail("");
            inform("");
            try {
              if (receipt) {
                await api(path + "/deposit", session, { kind, day, cents: total, intakeId: receipt.id });
                done(receipt.id, total);
              } else {
                const result = await api<{ queued?: number; undone?: boolean }>(path + "/operations", session, {
                  kind,
                  id,
                });
                if (result.undone) refresh();
                else inform(result.queued ? "Avisos en cola · " + result.queued : "No se generaron avisos.");
              }
            } catch (e) {
              if (e instanceof ApiError && e.status === 401) end?.();
              else fail(e instanceof Error ? e.message : "Comprueba el movimiento antes de volver a intentarlo.");
            } finally {
              pending(false);
              lock.current = false;
            }
          },
        },
        { label: "Cancelar", tone: "cancel" },
      ],
    });
  }
  return (
    <Sheet
      visible
      fullHeight
      busy={busy}
      title={receipt ? "Guardar en ahorro" : "Pagos con ahorro"}
      subtitle={data.name}
      onClose={back}
      onBack={back}
    >
      <SomaDialog spec={dialog} onClose={() => ask(null)} />
      {!!error && <FormError text={error} />}
      {!!message && <Note>{message}</Note>}
      {receipt ? (
        <>
          <Image
            key={retry}
            resizeMode="contain"
            style={styles.image}
            source={receiptImage(session, `manage/groups/${slug}/review/${receipt.id}/image`)}
            onLoad={() => verify(true)}
            onError={() => {
              verify(false);
              fail("No pudimos abrir el comprobante.");
            }}
          />
          <Note>{[receipt.bank, receipt.reference].filter(Boolean).join(" · ") || "Comprobante pendiente"}</Note>
          {receipt.amount == null ? (
            <Field label="Monto del comprobante">
              <CashAmount label="Monto" value={text} invalid={!!text && !total} onChange={write} />
            </Field>
          ) : (
            <Text style={styles.amount}>{money(total / 100)}</Text>
          )}
          <Field label="Fecha del depósito">
            <DateField today={data.today} value={day} onChange={change} />
          </Field>
          {data.deposits?.extraMin !== undefined && (
            <>
              <Note>
                Todo el monto va al ahorro extra. Mínimo {money(data.deposits.extraMin / 100)} · Hasta{" "}
                {data.deposits.extraUntil}.
              </Note>
              <PrimaryButton
                disabled={!verified || !choices.extra || busy}
                label="Guardar en ahorro extra"
                onPress={() =>
                  confirm(
                    "extra",
                    "Guardar en ahorro extra",
                    shortDay(day) + " · Las cuotas pendientes quedarán sin cambios.",
                  )
                }
              />
            </>
          )}
          {data.deposits?.december && (
            <>
              <Note>
                En diciembre de {data.deposits.year} se cubren primero los saldos pendientes y se ahorra el resto.
              </Note>
              <GhostButton
                disabled={!verified || !choices.december || busy}
                label="Aplicar ahorro de diciembre"
                onPress={() =>
                  confirm(
                    "december",
                    "Aplicar ahorro de diciembre",
                    shortDay(day) + " · Solo el excedente quedará como ahorro.",
                  )
                }
              />
            </>
          )}
        </>
      ) : history ? (
        <>
          {!history.actions.length && <Note>Este socio todavía no tiene pagos con ahorro.</Note>}
          {history.actions.map((row) => (
            <View style={styles.row} key={row.id}>
              <Text style={styles.amount}>{money(row.cents / 100)}</Text>
              <Note>
                {new Date(row.date).toLocaleString("es-EC")} · Ahorro de {row.name}
              </Note>
              {row.undone ? (
                <Note>Pago deshecho</Note>
              ) : (
                <>
                  {history.notify && (
                    <GhostButton
                      disabled={busy}
                      label="Avisar por WhatsApp"
                      onPress={() =>
                        confirm(
                          "notify",
                          "Enviar aviso",
                          "Se notificará este pago por WhatsApp.",
                          row.cents,
                          row.id,
                        )
                      }
                    />
                  )}
                  <GhostButton
                    disabled={busy}
                    label="Deshacer pago"
                    onPress={() =>
                      confirm(
                        "undo",
                        "Deshacer pago",
                        "Se restablecerán los cargos y el ahorro de " + row.name + ".",
                        row.cents,
                        row.id,
                      )
                    }
                  />
                </>
              )}
            </View>
          ))}
        </>
      ) : (
        !error && <Note>Consultando pagos…</Note>
      )}
      {!!error && ((!receipt && !history) || (receipt && !verified)) && (
        <GhostButton
          label="Volver a cargar"
          onPress={() => {
            fail("");
            reload(retry + 1);
          }}
        />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { padding: 16, gap: 8, borderRadius: 18, backgroundColor: brand.paper },
  amount: { fontSize: 24, fontWeight: "800", color: brand.forest, fontVariant: ["tabular-nums"] },
  image: { width: "100%", height: 220, borderRadius: 16, backgroundColor: brand.paper },
});
