import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Switch, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import { brand, typography } from "../brand";
import Tap from "../components/Tap";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { money, monthShort, periodName, shortDay } from "../member/format";
import { Field, FormError, GhostButton, Note, PrimaryButton, Sheet, TextBox } from "../member/finance/kit";
import { Card, Row, s } from "../member/ui";

type Payout = {
  id: string;
  period: string;
  recipient: string;
  total: number;
  paidOn: string;
  reversed: boolean;
  reason: string | null;
  outstanding: number;
  segments: { key: "paid" | "savings" | "fund"; label: string; amount: number; pct: number }[];
  items: {
    name: string;
    amount: number;
    paid: number;
    fee: number;
    agasajo: number;
    fund: number;
    outstanding: number;
  }[];
};
type Overview = {
  year: number;
  today: string;
  enabled: boolean;
  since: string | null;
  recipient: string | null;
  next: string | null;
  delivered: number;
  payouts: Payout[];
  revision?: string;
  initial?: string;
  recipientId?: string | null;
  recipients?: { userId: string; fullName: string }[];
  pending?: { period: string; total: number }[];
};
const colors = { paid: brand.forest, savings: "#C48B2D", fund: "#556DA4" };

function Breakdown({ p }: { p: Payout }) {
  return (
    <>
      <Card style={{ gap: 12 }}>
        <Text style={s.small}>
          {p.reversed ? "Revertida" : "Entregada"} · {shortDay(p.paidOn)} · {p.recipient}
        </Text>
        <Text style={typography.title}>{money(p.total)}</Text>
        <View style={{ flexDirection: "row", height: 8, borderRadius: 4, overflow: "hidden" }}>
          {p.segments.map((a) => (
            <View key={a.key} style={{ flex: a.pct, backgroundColor: colors[a.key] }} />
          ))}
        </View>
        {p.segments.map((a) => (
          <Row key={a.key} style={{ gap: 8 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors[a.key] }} />
            <Text style={[s.small, st.fill]}>{a.label}</Text>
            <Text style={s.label}>{money(a.amount)}</Text>
          </Row>
        ))}
      </Card>
      {p.reversed ? (
        <Note>{p.reason || "Esta entrega se revirtió."}</Note>
      ) : p.outstanding > 0 ? (
        <Note>Los socios aún deben {money(p.outstanding)}. Al pagar, reponen el dinero adelantado.</Note>
      ) : null}
      <Text style={s.label}>Por socio</Text>
      {p.items.map((i, index) => (
        <View key={index} style={st.line}>
          <Row>
            <Text style={[s.label, st.fill]}>{i.name}</Text>
            <Text style={s.label}>{money(i.amount)}</Text>
          </Row>
          <Text style={s.small}>
            {[
              i.paid > 0 && "Pagó " + money(i.paid),
              i.fee > 0 && "Ahorro " + money(i.fee),
              i.agasajo > 0 && "Agasajo " + money(i.agasajo),
              i.fund > 0 && "Fondo " + money(i.fund),
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          {!p.reversed && i.paid < i.amount && (
            <Text style={{ color: i.outstanding ? "#925119" : brand.forest }}>
              {i.outstanding ? "Pendiente " + money(i.outstanding) : "Anticipo repuesto"}
            </Text>
          )}
        </View>
      ))}
    </>
  );
}

export function AdminPayouts({
  session,
  slug,
  end,
  close,
  changed,
}: {
  session: Session;
  slug: string;
  end: () => void;
  close: () => void;
  changed: () => void;
}) {
  const path = "manage/groups/" + slug + "/payouts";
  const [data, set] = useState<Overview>();
  const [attempt, retry] = useState(0);
  const [error, fail] = useState("");
  const [notice, notify] = useState("");
  const [busy, working] = useState(false);
  const lock = useRef(false);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const [page, go] = useState("home");
  const [enabled, toggle] = useState(false);
  const [recipient, select] = useState("");
  const [since, pick] = useState("");
  const [reason, explain] = useState("");
  const [reversing, reverse] = useState(false);
  useEffect(() => {
    let alive = true;
    api<Overview>(path, session)
      .then((d) => {
        if (alive) set(d);
      })
      .catch((e) => {
        if (!alive) return;
        if (e instanceof ApiError && e.status === 401) end();
        else fail(e.message);
      });
    return () => {
      alive = false;
    };
  }, [attempt, path, session, end]);
  const home = () => {
    go("home");
    reverse(false);
    explain("");
    fail("");
    notify("");
  };
  const refresh = () => {
    home();
    set(undefined);
    retry((v) => v + 1);
  };
  const config = page === "config";
  const p = data?.payouts.find((a) => a.id === page);
  const editable = !!data?.revision && session.role === "admin";
  const account = data?.recipients?.find((a) => a.userId === recipient);
  const start = config ? since : data?.since;
  const due = data?.pending?.filter((a) => start && a.period >= start) ?? [];
  const total = due.reduce((sum, a) => sum + Math.round(a.total * 100), 0) / 100;
  async function submit(action: string, body: object) {
    if (lock.current || !editable) return;
    lock.current = true;
    working(true);
    fail("");
    try {
      const result = await api<{ total?: number }>(path + "/" + action, session, {
        ...body,
        revision: data?.revision,
      });
      changed();
      refresh();
      notify(
        action === "config"
          ? "Configuración guardada."
          : action === "reverse"
            ? "Entrega revertida."
            : result.total
              ? "Se entregaron " + money(result.total) + "."
              : "No se hicieron entregas.",
      );
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end();
      else {
        if (e instanceof ApiError && e.status === 409) refresh();
        fail(e instanceof Error ? e.message : "Revisa el historial antes de volver a intentar.");
      }
    } finally {
      working(false);
      lock.current = false;
    }
  }
  function confirm(action: "config" | "run" | "reverse") {
    if (!data) return;
    const undo = action === "reverse";
    const save = action === "config";
    const body = undo
      ? { id: p?.id, reason: reason.trim() }
      : save
        ? { enabled, recipientUserId: recipient || null, since }
        : {};
    ask({
      title: undo
        ? "¿Revertir la entrega?"
        : save
          ? enabled
            ? "¿Guardar la entrega automática?"
            : "¿Pausar las entregas?"
          : "¿Entregar ahora?",
      message: undo
        ? "Se anulará el ingreso personal y se devolverá el dinero al grupo." +
          (data.enabled ? " El siguiente corte podría volver a entregarlo." : "")
        : save && !enabled
          ? "Las entregas anteriores se conservan."
          : "Se entrega la cuota completa aunque algunos socios aún deban. Se usa primero su ahorro y luego el fondo. SOMA puede enviar avisos por WhatsApp.",
      details:
        save && !enabled
          ? []
          : [
              { label: "Cuenta", value: (undo ? p?.recipient : save ? account?.fullName : data.recipient) ?? "" },
              { label: undo ? "Mes" : "Desde", value: periodName(p?.period || start || "") },
              {
                label: undo ? "A revertir" : save ? "Ya vencido" : "A entregar",
                value: money(p?.total ?? total),
                highlight: true,
              },
            ],
      tone: undo ? "danger" : "forest",
      actions: [
        {
          label: undo ? "Revertir" : save ? "Guardar" : "Entregar " + money(total),
          tone: undo ? "danger" : "primary",
          onPress: () => void submit(action, body),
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
      title={config ? "Entrega automática" : p ? periodName(p.period) : "Entregas de gestión"}
      pageKey={page}
      onClose={close}
      onBack={page === "home" ? undefined : home}
    >
      {notice && <Note>{notice}</Note>}
      {!data ? (
        error ? (
          <GhostButton label="Volver a consultar" onPress={refresh} />
        ) : (
          <ActivityIndicator color={brand.forest} />
        )
      ) : config ? (
        <>
          <Row>
            <Text style={[s.label, st.fill]}>Entregar al día siguiente del vencimiento</Text>
            <Switch value={enabled} onValueChange={toggle} disabled={busy} />
          </Row>
          {enabled && (
            <>
              <Field label="Cuenta personal que recibe la gestión">
                {data.recipients?.length ? (
                  data.recipients.map((a) => (
                    <Tap
                      key={a.userId}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: a.userId === recipient }}
                      style={st.choice}
                      onPress={() => select(a.userId)}
                    >
                      <Text style={[s.label, st.fill]}>{a.fullName}</Text>
                      <Ionicons
                        name={recipient === a.userId ? "radio-button-on" : "radio-button-off"}
                        size={22}
                        color={brand.forest}
                      />
                    </Tap>
                  ))
                ) : (
                  <Note>No hay cuentas personales activas.</Note>
                )}
              </Field>
              <Field label={"Primer mes de gestión · " + data.year}>
                <View style={st.grid}>
                  {Array.from({ length: 12 }, (_, i) => {
                    const month = data.year + "-" + String(i + 1).padStart(2, "0");
                    return (
                      <Tap
                        key={month}
                        accessibilityRole="button"
                        accessibilityState={{ selected: month === since }}
                        style={[st.month, month === since && { backgroundColor: brand.forest }]}
                        onPress={() => pick(month)}
                      >
                        <Text style={[s.label, month === since && { color: "white" }]}>{monthShort(i)}</Text>
                      </Tap>
                    );
                  })}
                </View>
              </Field>
              {total > 0 && <Note>El siguiente corte incluirá {money(total)} de cargos ya vencidos.</Note>}
            </>
          )}
          <PrimaryButton
            label="Guardar cambios"
            busy={busy}
            disabled={
              (enabled && !account) ||
              (enabled === data.enabled && (!enabled || (recipient === data.recipientId && since === data.since)))
            }
            onPress={() => confirm("config")}
          />
        </>
      ) : p ? (
        <>
          <Breakdown p={p} />
          {editable &&
            !p.reversed &&
            (reversing ? (
              <>
                <Field label="Motivo de la reversión" hint="Escribe al menos 5 caracteres.">
                  <TextBox value={reason} onChangeText={explain} maxLength={500} placeholder="¿Qué ocurrió?" />
                </Field>
                <PrimaryButton
                  label="Revertir entrega"
                  tone="danger"
                  disabled={reason.trim().length < 5}
                  busy={busy}
                  onPress={() => confirm("reverse")}
                />
              </>
            ) : (
              <GhostButton label="Revertir entrega" onPress={() => reverse(true)} />
            ))}
        </>
      ) : (
        <>
          <View style={st.hero}>
            <Text style={st.light}>Entregado · {data.year}</Text>
            <Text style={[st.light, typography.title, { color: "white", fontSize: 32 }]}>
              {money(data.delivered)}
            </Text>
            <Text style={st.light}>
              {data.enabled ? data.recipient || "Cuenta inactiva" : "Entrega automática desactivada"}
            </Text>
          </View>
          {data.enabled && data.recipient && (
            <Text style={s.small}>
              {data.next
                ? data.next <= data.today
                  ? "Hay cargos vencidos para el siguiente corte."
                  : "Próximo corte desde el " +
                    shortDay(data.next) +
                    " de " +
                    data.next.slice(0, 4) +
                    " a las 08:00 de Ecuador."
                : "Sin cargos por entregar."}
            </Text>
          )}
          {editable && data.enabled && data.recipient && total > 0 && (
            <>
              {due.map((a) => (
                <Row key={a.period}>
                  <Text style={[s.small, st.fill]}>{periodName(a.period)}</Text>
                  <Text style={s.label}>{money(a.total)}</Text>
                </Row>
              ))}
              <PrimaryButton
                label={"Entregar ahora · " + money(total)}
                busy={busy}
                onPress={() => confirm("run")}
              />
            </>
          )}
          {editable && (
            <GhostButton
              label="Configurar entregas"
              onPress={() => {
                notify("");
                fail("");
                toggle(data.enabled);
                select(data.recipientId || "");
                pick(data.initial || "");
                go("config");
              }}
            />
          )}
          <Row>
            <Text style={[s.label, st.fill]}>Historial</Text>
            <Tap
              accessibilityRole="button"
              accessibilityLabel="Actualizar entregas"
              style={{ padding: 12 }}
              onPress={refresh}
            >
              <Ionicons name="refresh" size={21} color={brand.forest} />
            </Tap>
          </Row>
          {!data.payouts.length && <Text style={s.small}>Aún no se ha entregado dinero a administración.</Text>}
          {data.payouts.map((a) => (
            <Tap
              key={a.id}
              accessibilityRole="button"
              style={st.choice}
              onPress={() => {
                fail("");
                notify("");
                go(a.id);
              }}
            >
              <View style={st.fill}>
                <Text style={s.label}>{periodName(a.period)}</Text>
                <Text style={s.small}>
                  {a.reversed
                    ? "Revertida"
                    : a.outstanding
                      ? "Socios deben " + money(a.outstanding)
                      : shortDay(a.paidOn)}
                </Text>
              </View>
              <Text style={[s.label, a.reversed && { textDecorationLine: "line-through" }]}>{money(a.total)}</Text>
              <Ionicons name="chevron-forward" size={18} color={brand.muted} />
            </Tap>
          ))}
        </>
      )}
      <FormError text={error} />
      <SomaDialog spec={dialog} onClose={() => ask(null)} />
    </Sheet>
  );
}
const st = StyleSheet.create({
  fill: { flex: 1 },
  line: { gap: 5, paddingVertical: 9, borderBottomColor: brand.line, borderBottomWidth: 1 },
  hero: { backgroundColor: brand.forestDeep, padding: 20, borderRadius: 20, gap: 6 },
  light: { color: "white", fontSize: 16 },
  choice: {
    backgroundColor: brand.surface,
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  month: {
    width: "23%",
    minHeight: 46,
    backgroundColor: brand.surface,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
