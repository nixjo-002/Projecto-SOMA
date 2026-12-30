import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Switch, Text } from "react-native";
import { api, ApiError, type Session } from "../api";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import Tap from "../components/Tap";
import {
  DateField,
  Field,
  FormError,
  GhostButton,
  MoneyBox,
  Note,
  PrimaryButton,
  Segmented,
  Sheet,
  TextBox,
  Chips,
} from "../member/finance/kit";
import { money, monthShort, monthLong, shortDay } from "../member/format";
import { Card, Eyebrow, Row, s } from "../member/ui";
import {
  available,
  canDeposit,
  depositWindow,
  matches,
  statuses,
  type Capital,
  type Sale,
  type Venture,
  type Withdrawal,
} from "./capital";
import { decimal } from "./activityDraft";
import { LoanFundingDetail } from "./LoanFundingDetail";

export type Action =
  | { kind: "withdrawal"; row: Withdrawal }
  | { kind: "settings" | "deposit" }
  | { kind: "venture"; venture: Venture };
type Props = {
  action: Action;
  data: Capital;
  session: Session;
  path: string;
  close: () => void;
  end: () => void;
  done: (msg: string) => void;
};
export function CapitalActions({ action, data, session, path, close, end, done }: Props) {
  const w = action.kind === "withdrawal" ? action.row : null;
  const v = action.kind === "venture" ? action.venture : null;
  const { books, settings: c, today } = data;
  const dates = depositWindow(books.cycleYear, c.lastDepositMonth, today);
  const [day, date] = useState(today <= dates.max ? today : "");
  const [query, search] = useState("");
  const [user, pick] = useState("");
  const [limit, more] = useState(8);
  const [reference, ref] = useState("");
  const [bank, nameBank] = useState("");
  const [method, choose] = useState<"cash" | "transfer" | "other">("cash");
  const [note, write] = useState("");
  const [amount, type] = useState(
    w?.status === "pending" ? String(w.requested_amount) : w && available(w) ? String(available(w)) : "",
  );
  const [settings, set] = useState({
    ...c,
    minDeposit: String(c.minDeposit),
    targetExtraPercent: String(c.targetExtraPercent),
    targetAgasajoPercent: String(c.targetAgasajoPercent),
  });
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const [sales, list] = useState<Sale[]>();
  const [reverse, select] = useState<Sale>();
  const [reason, explain] = useState("");
  const [idempotencyKey] = useState(() => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
  const lock = useRef(false);
  const n = decimal(amount);
  const members = books.members.filter((p) => canDeposit(p) && matches(p.name, query));
  const person = books.members.find((p) => p.userId === user);
  const validPercent = (x: string) => decimal(x) >= 0 && decimal(x) <= 100;
  const title = w
    ? "Retiro de ahorro"
    : v
      ? v.title
      : action.kind === "deposit"
        ? "Registrar depósito"
        : "Ajustes del ahorro";
  useEffect(() => {
    if (!v) return;
    let live = true;
    api<Sale[]>(path + "sales", session, { id: v.id })
      .then((rows) => {
        if (live) list(rows);
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) end();
        else fail(e.message || "No se pudieron cargar las ventas.");
      });
    return () => {
      live = false;
    };
  }, [v, session, path, end]);
  async function save(route: string, input: object, msg: string) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      await api(path + route, session, input);
      done(msg);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end();
      else
        fail(
          e instanceof Error ? e.message : "No se pudo guardar. Revisa el historial antes de volver a intentarlo.",
        );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  function confirm(label: string, message: string, route: string, input: object, msg: string, danger = false) {
    ask({
      title: label,
      message,
      tone: danger ? "danger" : "forest",
      actions: [
        { label, tone: danger ? "danger" : "primary", onPress: () => void save(route, input, msg) },
        { label: "Volver", tone: "cancel" },
      ],
    });
  }
  const moneyField = (label: string) => (
    <Field label={label}>
      <MoneyBox value={amount} onChange={type} />
    </Field>
  );
  const setting = (key: "minDeposit" | "targetExtraPercent" | "targetAgasajoPercent", label: string) => (
    <Field label={label}>
      <TextBox
        keyboardType="decimal-pad"
        value={settings[key]}
        onChangeText={(value) => set({ ...settings, [key]: value })}
      />
    </Field>
  );
  return (
    <Sheet
      fullHeight
      visible
      title={title}
      busy={busy}
      onClose={close}
      footer={error ? <FormError text={error} /> : undefined}
    >
      {action.kind === "deposit" && (
        <>
          <Field label="Socio">
            {person ? (
              <GhostButton
                label={person.name + " · Cambiar"}
                onPress={() => {
                  pick("");
                  search("");
                }}
              />
            ) : (
              <>
                <TextBox placeholder="Buscar por nombre" value={query} onChangeText={search} />
                {members.slice(0, limit).map((m) => (
                  <Tap
                    key={m.userId}
                    accessibilityRole="button"
                    onPress={() => pick(m.userId)}
                    style={{ paddingVertical: 14 }}
                  >
                    <Text style={s.label}>{m.name}</Text>
                  </Tap>
                ))}
                {!members.length && <Text style={s.small}>No se encontraron socios habilitados.</Text>}
                {members.length > limit && <GhostButton label="Ver más socios" onPress={() => more(limit + 10)} />}
              </>
            )}
          </Field>
          {person && (
            <>
              {moneyField("Monto · mínimo " + money(c.minDeposit))}
              <Field label="Fecha del depósito">
                <DateField
                  value={day}
                  today={today}
                  cycleStart={dates.min}
                  min={dates.min}
                  max={dates.max}
                  onChange={date}
                />
              </Field>
              <Field label="Banco (opcional)">
                <TextBox maxLength={100} value={bank} onChangeText={nameBank} />
              </Field>
              <Field label="Referencia (opcional)">
                <TextBox maxLength={100} value={reference} onChangeText={ref} />
              </Field>
              <PrimaryButton
                label="Registrar depósito"
                busy={busy}
                disabled={!(n >= c.minDeposit && day >= dates.min && day <= dates.max)}
                onPress={() =>
                  confirm(
                    "Registrar depósito",
                    person.name + " · " + money(n) + " · " + day,
                    "deposit",
                    { userId: user, amount: n, day, bankName: bank, transactionId: reference },
                    "Depósito registrado",
                  )
                }
              />
            </>
          )}
        </>
      )}
      {action.kind === "settings" && (
        <>
          <Row>
            <Text style={[s.label, { flex: 1 }]}>Ahorro extra</Text>
            <Switch value={settings.enabled} onValueChange={(enabled) => set({ ...settings, enabled })} />
          </Row>
          {settings.enabled && (
            <>
              <Row>
                <Text style={[s.label, { flex: 1 }]}>Pausar depósitos</Text>
                <Switch
                  value={settings.depositsPaused}
                  onValueChange={(depositsPaused) => set({ ...settings, depositsPaused })}
                />
              </Row>
              {setting("minDeposit", "Depósito mínimo en dólares")}
              <Field label={"Último mes para depositar · " + monthLong(settings.lastDepositMonth - 1)}>
                <Chips
                  items={Array.from({ length: 12 }, (_, i) => ({ key: String(i + 1), label: monthShort(i) }))}
                  selected={String(settings.lastDepositMonth)}
                  onPick={(m) => set({ ...settings, lastDepositMonth: Number(m) })}
                />
              </Field>
              <Eyebrow>Próximos préstamos</Eyebrow>
              <Text style={s.small}>
                Si una bolsa no alcanza, las otras completan el préstamo. Los anteriores conservan su reparto.
              </Text>
              {setting("targetExtraPercent", "Del préstamo, % con ahorro extra")}
              {setting("targetAgasajoPercent", "De la parte del grupo, % con agasajo")}
            </>
          )}
          <PrimaryButton
            label="Guardar ajustes"
            busy={busy}
            disabled={
              settings.enabled &&
              !(
                decimal(settings.minDeposit) >= 1 &&
                decimal(settings.minDeposit) <= 100000 &&
                validPercent(settings.targetExtraPercent) &&
                validPercent(settings.targetAgasajoPercent)
              )
            }
            onPress={() =>
              void save(
                "settings",
                settings.enabled
                  ? {
                      ...settings,
                      minDeposit: decimal(settings.minDeposit),
                      targetExtraPercent: decimal(settings.targetExtraPercent),
                      targetAgasajoPercent: decimal(settings.targetAgasajoPercent),
                    }
                  : { ...c, enabled: false },
                "Ajustes guardados",
              )
            }
          />
        </>
      )}
      {w && (
        <>
          <Card>
            <Eyebrow>{statuses[w.status]}</Eyebrow>
            <Text style={s.title}>{w.name}</Text>
            <Text style={s.label}>Solicitado {money(w.requested_amount)}</Text>
            {w.reason && <Text style={s.small}>{w.reason}</Text>}
            {w.approved_amount != null && (
              <Text style={s.label}>
                Aprobado {money(w.approved_amount)} · Entregado {money(w.delivered)}
              </Text>
            )}
            {w.decision_note && <Text style={s.small}>{w.decision_note}</Text>}
            {w.status === "approved" && (
              <>
                <Text style={s.title}>Falta entregar {money(w.remaining ?? 0)}</Text>
                <Text style={s.small}>Disponible hoy {money(available(w))}</Text>
                {available(w) < (w.remaining ?? 0) && (
                  <Note>
                    Parte del ahorro sigue en uso. Próximo corte el {shortDay(w.nextCutDate.slice(0, 10))}.
                  </Note>
                )}
              </>
            )}
            {w.deliveries.map((d) => (
              <Text key={d.id} style={s.small}>
                {[
                  shortDay(d.delivered_at.slice(0, 10)),
                  d.method === "cash" ? "Efectivo" : d.method === "transfer" ? "Transferencia" : "Otro",
                  money(d.amount),
                  d.reference,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            ))}
          </Card>
          {!books.cycleClosed && w.status === "pending" && (
            <>
              {moneyField("Monto a aprobar")}
              <Field label="Nota (obligatoria al rechazar)">
                <TextBox value={note} maxLength={500} onChangeText={write} />
              </Field>
              <PrimaryButton
                label="Aprobar retiro"
                busy={busy}
                disabled={!(n > 0 && n <= w.requested_amount)}
                onPress={() =>
                  confirm(
                    "Aprobar retiro",
                    w.name + " · " + money(n) + ". La entrega se registra aparte.",
                    "approve",
                    { id: w.id, amount: n, note },
                    "Retiro aprobado",
                  )
                }
              />
              <GhostButton
                label="Rechazar solicitud"
                disabled={!note.trim() || busy}
                onPress={() =>
                  confirm(
                    "Rechazar solicitud",
                    w.name + " · " + note,
                    "reject",
                    { id: w.id, reason: note },
                    "Solicitud rechazada",
                    true,
                  )
                }
              />
            </>
          )}
          {!books.cycleClosed && w.status === "approved" && (
            <>
              {available(w) > 0 && (
                <>
                  {moneyField("Entrega de hoy")}
                  <Segmented
                    adaptive
                    value={method}
                    options={[
                      { label: "Efectivo", value: "cash" },
                      { label: "Transferencia", value: "transfer" },
                      { label: "Otro", value: "other" },
                    ]}
                    onChange={choose}
                  />
                  <Field label="Referencia (opcional)">
                    <TextBox value={reference} maxLength={200} onChangeText={ref} />
                  </Field>
                  <PrimaryButton
                    label="Registrar entrega"
                    busy={busy}
                    disabled={!(n > 0 && n <= available(w))}
                    onPress={() =>
                      confirm(
                        "Registrar entrega",
                        w.name +
                          " · " +
                          money(n) +
                          ". Quedará pendiente " +
                          money((Math.round((w.remaining ?? 0) * 100) - Math.round(n * 100)) / 100) +
                          ".",
                        "deliver",
                        { id: w.id, amount: n, method, reference, idempotencyKey },
                        "Entrega registrada",
                      )
                    }
                  />
                </>
              )}
              <GhostButton
                label="Cerrar sin entregar el resto"
                disabled={busy}
                onPress={() =>
                  confirm(
                    "Cerrar retiro",
                    w.name + ". Se conservan las entregas y el ahorro restante vuelve a financiar préstamos.",
                    "cancel",
                    { id: w.id },
                    "Retiro cerrado",
                    true,
                  )
                }
              />
            </>
          )}
        </>
      )}
      {v && (
        <>
          <LoanFundingDetail
            id={v.id}
            principal={v.principal}
            activity={{ archived: !!v.archived, recovered: v.capitalReturned, gain: v.earned }}
            context={{ session, slug: path.split("/")[2], onSessionEnd: end }}
          />
          <Eyebrow>Ventas a personas externas</Eyebrow>
          {!sales && !error && <ActivityIndicator />}
          {sales?.length === 0 && <Text style={s.small}>Sin ventas externas.</Text>}
          {sales?.map((x) => (
            <Card key={x.id}>
              <Text style={s.label}>
                {shortDay(x.sold_at.slice(0, 10))} · {money(x.amount)}
              </Text>
              {x.buyer_note && <Text style={s.small}>{x.buyer_note}</Text>}
              {x.reversed_at ? (
                <Text style={s.small}>Anulada · {x.reversed_reason}</Text>
              ) : (
                !books.cycleClosed &&
                !v.archived &&
                (reverse?.id === x.id ? (
                  <>
                    <Field label="Motivo de anulación">
                      <TextBox value={reason} onChangeText={explain} maxLength={300} />
                    </Field>
                    <PrimaryButton
                      tone="danger"
                      label="Anular venta"
                      disabled={!reason.trim()}
                      busy={busy}
                      onPress={() =>
                        confirm(
                          "Anular venta",
                          money(x.amount) + " · " + reason,
                          "reverse",
                          { id: v.id, saleId: x.id, reason },
                          "Venta anulada",
                          true,
                        )
                      }
                    />
                    <GhostButton label="Cancelar" onPress={() => select(undefined)} />
                  </>
                ) : (
                  <GhostButton
                    label="Anular"
                    onPress={() => {
                      select(x);
                      explain("");
                    }}
                  />
                ))
              )}
            </Card>
          ))}
          {sales && !books.cycleClosed && !v.archived && !reverse && (
            <>
              {moneyField("Nueva venta")}
              <Field label="Comprador o nota (opcional)">
                <TextBox value={note} onChangeText={write} maxLength={300} />
              </Field>
              <PrimaryButton
                label="Registrar venta"
                disabled={!(n > 0)}
                busy={busy}
                onPress={() =>
                  confirm(
                    "Registrar venta",
                    v.title + " · " + money(n),
                    "sell",
                    { id: v.id, amount: n, buyerNote: note, idempotencyKey },
                    "Venta registrada",
                  )
                }
              />
            </>
          )}
        </>
      )}
      <SomaDialog spec={dialog} onClose={() => ask(null)} />
    </Sheet>
  );
}
