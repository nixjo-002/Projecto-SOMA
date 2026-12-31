import { useEffect, useMemo, useState, useRef } from "react";
import { ActivityIndicator, Text, View, Switch } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import {
  DateField,
  Field,
  FormError,
  GhostButton,
  Note,
  PrimaryButton,
  Segmented,
  Sheet,
  TextBox,
} from "../member/finance/kit";
import { money, shortDay, periodName } from "../member/format";
import { Card, Row, s } from "../member/ui";
import { decimal } from "./activityDraft";
import { normalized } from "./cycle";
import { cents, groupDebts, outstanding, range, type RecordRow } from "./reports";

export type Operation = "in" | "out" | "simulation" | "recovery";
type Props = {
  session: Session;
  path: string;
  period: string;
  today: string;
  operation: Operation;
  close: () => void;
  done: (msg: string) => void;
  end: () => void;
};
type Owner = { id: string; name: string; external: boolean };
type Source = { userId: string; fullName: string; available: number };
type Plan = {
  revision: string;
  shares: { id: string; amount: number; remaining: number }[];
  pending: number;
  applied: number;
};
type Adjustment = { id: string; day: string; amount: number; description: string; target: string };
const titles = {
  in: "Registrar ingreso",
  out: "Registrar salida",
  simulation: "Simular intereses",
  recovery: "Por devolver",
};
const date = (day: string) => shortDay(day) + " " + day.slice(0, 4);
export function ReportOperations({ operation: op, path, session, period, today, close, done, end }: Props) {
  const simulation = op === "simulation";
  const recovery = op === "recovery";
  const year = period.slice(0, 4);
  const limits = simulation ? { from: year + "-01-01", to: year + "-12-31" } : range(period);
  const [day, choose] = useState(today < limits.from ? limits.from : today > limits.to ? limits.to : today);
  const [page, go] = useState<"main" | "owner" | "payment" | "preview">("main");
  const [amount, type] = useState("");
  const [description, write] = useState("");
  const [target, setTarget] = useState<"collected" | "planned">("collected");
  const [negative, subtract] = useState(false);
  const [recoverable, toggle] = useState(false);
  const [owner, assign] = useState<Owner>();
  const [query, search] = useState("");
  const [owners, list] = useState<Owner[]>();
  const [adjustments, adjust] = useState<Adjustment[]>();
  const [rows, set] = useState<RecordRow[]>();
  const [selected, pick] = useState<string[]>([]);
  const [filter, filterBy] = useState<"pending" | "all">("pending");
  const [find, look] = useState("");
  const [source, select] = useState<Source>();
  const [mode, change] = useState<"cash" | "savings">("cash");
  const [savings, sources] = useState<{ allowed: boolean; reason?: string; members: Source[] }>();
  const [plan, show] = useState<Plan>();
  const [busy, working] = useState(false);
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const lock = useRef(false);
  const resource =
    page === "owner"
      ? "owners"
      : page === "payment" && mode === "savings"
        ? "savings"
        : page === "main" && recovery
          ? "recovery"
          : simulation
            ? "adjustments"
            : "";
  useEffect(() => {
    if (!resource) return;
    let live = true;
    api<unknown>(path + resource, session)
      .then((v) => {
        if (!live) return;
        if (resource === "owners") list(v as Owner[]);
        else if (resource === "savings") sources(v as typeof savings);
        else if (resource === "recovery") set(v as RecordRow[]);
        else adjust(v as Adjustment[]);
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) end();
        else fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [resource, path, session, end, attempt]);
  const back = () => {
    fail("");
    search("");
    go(page === "preview" ? "payment" : "main");
  };
  const selectedIds = useMemo(() => new Set(selected), [selected]);
  const items = useMemo(() => rows?.filter(r => selectedIds.has(r.id)) ?? [], [rows, selectedIds]);
  const byId = useMemo(() => new Map(items.map(r => [r.id, r])), [items]);
  const value = decimal(amount);
  const total = items.reduce((n, r) => n + outstanding(r), 0);
  const payload = {
    ids: selected,
    amount: value,
    owner: items[0]?.owner,
    userId: mode === "savings" ? source?.userId : undefined,
  };
  const groups = useMemo(() => groupDebts(rows ?? []), [rows]);
  const valid = value > 0 && description.trim().length > 0 && (!recoverable || owner);
  const ready =
    value > 0 &&
    cents(value) <= total &&
    (mode === "cash" || (savings?.allowed && source && cents(source.available) >= cents(value)));
  const ownerBody = (o?: Owner) =>
    !o ? {} : !o.id ? { externalName: o.name } : o.external ? { externalId: o.id } : { memberId: o.id };
  async function execute(action: string, input: object, msg: string) {
    if (lock.current) return;
    lock.current = true;
    working(true);
    fail("");
    try {
      if (action === "preview") {
        show(await api<Plan>(path + action, session, input));
        go("preview");
      } else {
        await api(path + action, session, input);
        done(msg);
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end();
      else fail(e instanceof Error ? e.message : "Revisa los movimientos antes de repetir la operación.");
    } finally {
      lock.current = false;
      working(false);
    }
  }
  function confirm(title: string, message: string, action: string, input: object, msg: string, danger = false) {
    ask({
      title,
      message,
      tone: danger ? "danger" : "forest",
      actions: [
        {
          label: danger ? "Confirmar eliminación" : "Confirmar",
          tone: danger ? "danger" : "primary",
          onPress: () => void execute(action, input, msg),
        },
        { label: "Cancelar", tone: "cancel" },
      ],
    });
  }
  function save() {
    if (!valid) return;
    const signed = negative ? -value : value;
    confirm(
      simulation ? "¿Guardar simulación?" : op === "in" ? "¿Registrar ingreso?" : "¿Registrar salida?",
      money(signed) +
        " · " +
        description.trim() +
        " · " +
        date(day) +
        (owner ? " · " + owner.name : "") +
        (simulation
          ? "\nSolo afecta a la proyección de intereses."
          : recoverable
            ? "\nQuedará pendiente de devolución."
            : ""),
      simulation ? "simulate" : "movement",
      { type: op, target, amount: signed, description, day, recoverable, ...ownerBody(owner) },
      simulation ? "Simulación guardada." : "Movimiento registrado.",
    );
  }
  function chooseOwner(o: Owner) {
    if (!recovery) {
      assign(o);
      back();
      return;
    }
    confirm(
      "¿Asignar las salidas?",
      o.name + " · " + items.length + " salidas · " + money(items.reduce((n, r) => n + cents(r.amount), 0) / 100),
      "assign",
      {
        ids: selected,
        before: items.map((r) => ({ id: r.id, ownerId: r.owner, paidCents: cents(r.paid) })),
        ...ownerBody(o),
      },
      "Responsable actualizado.",
    );
  }
  function startPayment(debts: RecordRow[]) {
    pick(debts.map((r) => r.id));
    type((debts.reduce((n, r) => n + outstanding(r), 0) / 100).toFixed(2));
    change("cash");
    select(undefined);
    fail("");
    go("payment");
  }
  const visible = useMemo(() => {
    if (filter !== "all" || !rows) return [];
    const term = normalized(find);
    return term ? rows.filter(r => normalized((r.name || "") + " " + r.description).includes(term)) : rows;
  }, [filter, find, rows]);
  const matches = useMemo(() => {
    const term = normalized(query);
    return term ? owners?.filter(o => normalized(o.name).includes(term)) : owners;
  }, [owners, query]);
  return (
    <Sheet
      visible
      fullHeight
      busy={busy}
      title={
        page === "owner"
          ? "Elegir responsable"
          : page === "payment"
            ? "Registrar devolución"
            : page === "preview"
              ? "Revisar abono"
              : titles[op]
      }
      subtitle={recovery ? "Todo el grupo" : simulation ? "Ciclo " + year : periodName(period)}
      pageKey={page + filter}
      onBack={page === "main" ? undefined : back}
      onClose={close}
      footer={
        <View style={{ gap: 6 }}>
          {!!error && (
            <>
              <FormError text={error} />
              <GhostButton
                label="Actualizar consulta"
                onPress={() => {
                  fail("");
                  retry((v) => v + 1);
                  if (page !== "main") back();
                  pick([]);
                }}
              />
            </>
          )}
          {page === "payment" && (
            <PrimaryButton
              label="Revisar reparto"
              disabled={!ready}
              busy={busy}
              onPress={() => void execute("preview", payload, "")}
            />
          )}
          {page === "preview" && plan && (
            <PrimaryButton
              label={"Confirmar abono · " + money(plan.applied)}
              busy={busy}
              onPress={() => void execute("repay", { ...payload, revision: plan.revision }, "Abono registrado.")}
            />
          )}
          {page === "main" && recovery && filter === "all" && selected.length > 0 && (
            <PrimaryButton label={"Asignar responsable · " + items.length} onPress={() => go("owner")} />
          )}
        </View>
      }
    >
      {page === "owner" ? (
        <>
          <TextBox placeholder="Buscar o escribir un nombre" value={query} onChangeText={search} />
          {!matches
            ? !error && <ActivityIndicator />
            : matches
                .map((o) => (
                  <GhostButton
                    key={o.id}
                    label={o.name + (o.external ? " · Externo" : "")}
                    onPress={() => chooseOwner(o)}
                  />
                ))}
          {!!owners &&
            !!query.trim() &&
            query.trim().length <= 100 &&
            !owners.some((o) => normalized(o.name) === normalized(query.trim())) && (
              <GhostButton
                label={"Nueva persona · " + query.trim()}
                onPress={() => chooseOwner({ id: "", external: true, name: query.trim() })}
              />
            )}
        </>
      ) : page === "payment" ? (
        <>
          <Text style={s.label}>{items[0]?.name || items[0]?.description}</Text>
          <Text style={s.title}>Pendiente · {money(total / 100)}</Text>
          <Field
            label="Monto del abono"
            error={cents(value) > total ? "El abono supera el saldo pendiente." : undefined}
          >
            <TextBox value={amount} onChangeText={type} keyboardType="decimal-pad" />
          </Field>
          <Segmented<"cash" | "savings">
            options={[
              { value: "cash", label: "Dinero recibido" },
              { value: "savings", label: "Con ahorro" },
            ]}
            value={mode}
            onChange={change}
          />
          {mode === "savings" &&
            (!savings ? (
              !error && <ActivityIndicator />
            ) : !savings.allowed ? (
              <Note>{savings.reason || "No hay ahorro disponible."}</Note>
            ) : (
              <>
                <Note>Se descuenta del ahorro del socio al cierre. No entra efectivo en Caja.</Note>
                {source && (
                  <Text style={s.label}>
                    {source.fullName} · Disponible {money(source.available)}
                  </Text>
                )}
                {source && value > source.available && (
                  <FormError text="El ahorro disponible no cubre el abono." />
                )}
                {savings.members.map((m) => (
                  <GhostButton
                    key={m.userId}
                    label={m.fullName + " · " + money(m.available)}
                    onPress={() => select(m)}
                  />
                ))}
              </>
            ))}
        </>
      ) : page === "preview" && plan ? (
        <>
          <Text style={s.title}>{items[0]?.name || items[0]?.description}</Text>
          <Note>
            {mode === "savings"
              ? "Se usará el ahorro de " + source?.fullName + ". No entra efectivo."
              : "El dinero recibido se sumará a Caja."}
          </Note>
          {plan.shares.map((r) => {
            const item = byId.get(r.id);
            return (
              <Card key={r.id}>
                <Text style={s.label}>{item?.description}</Text>
                <Text style={s.small}>
                  {item && date(item.day)} · Abono {money(r.amount)} · Saldo {money(r.remaining)}
                </Text>
              </Card>
            );
          })}
          <Text style={s.label}>Quedará pendiente {money(plan.pending - plan.applied)}</Text>
        </>
      ) : recovery ? (
        <>
          <Segmented<"pending" | "all">
            options={[
              { value: "pending", label: "Por devolver" },
              { value: "all", label: "Todos y asignar" },
            ]}
            value={filter}
            onChange={(v) => {
              filterBy(v);
              pick([]);
            }}
          />
          {!rows ? (
            !error && <ActivityIndicator />
          ) : filter === "pending" ? (
            <>
              <Text style={s.title}>{money(groups.reduce((n, g) => n + g.total, 0) / 100)} por recuperar</Text>
              {!groups.length && <Note>No hay salidas pendientes.</Note>}
              {groups.map((g) => (
                <Card key={g.items[0].id}>
                  <Text style={s.label}>{g.name}</Text>
                  {g.items.map((r) => (
                    <Tap
                      key={r.id}
                      accessibilityRole="button"
                      onPress={() => startPayment([r])}
                      style={{ minHeight: 48, justifyContent: "center" }}
                    >
                      <Row>
                        <Text style={[s.small, { flex: 1 }]}>
                          {r.description} · {shortDay(r.day)}
                        </Text>
                        <Text style={s.label}>{money(outstanding(r) / 100)} ›</Text>
                      </Row>
                    </Tap>
                  ))}
                  <GhostButton label={"Abonar · " + money(g.total / 100)} onPress={() => startPayment(g.items)} />
                </Card>
              ))}
            </>
          ) : (
            <>
              <TextBox value={find} onChangeText={look} placeholder="Buscar responsable o concepto" />
              <Text style={s.small}>Marca una o varias salidas para asignarlas o corregir su responsable.</Text>
              {visible.map((r) => (
                <Card key={r.id}>
                  <Tap
                    disabled={!r.out}
                    accessibilityRole={r.out ? "checkbox" : "text"}
                    accessibilityState={{ checked: selectedIds.has(r.id) }}
                    style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 }}
                    onPress={() =>
                      pick(selectedIds.has(r.id) ? selected.filter((id) => id !== r.id) : [...selected, r.id])
                    }
                  >
                    {r.out && (
                      <Ionicons
                        name={selectedIds.has(r.id) ? "checkbox" : "square-outline"}
                        size={23}
                        color={brand.forest}
                      />
                    )}
                    <Text style={[s.label, { flex: 1 }]}>{r.description}</Text>
                    <Text style={s.label}>{money(r.out ? -r.amount : r.amount)}</Text>
                  </Tap>
                  <Text style={s.small}>
                    {date(r.day)} · {r.out ? r.name || "Sin asignar" : "Ingreso"}
                  </Text>
                  {r.recoverable && (
                    <Text style={s.small}>
                      Devuelto {money(r.paid)} · Pendiente {money(outstanding(r) / 100)}
                    </Text>
                  )}
                  {r.savings.map((p) => (
                    <GhostButton
                      key={p.id}
                      label={"Deshacer ahorro · " + p.name + " · " + money(p.amount)}
                      onPress={() =>
                        confirm(
                          "¿Deshacer el abono?",
                          p.name + " · " + money(p.amount) + ". Se restituirá su ahorro.",
                          "undo",
                          { ids: [r.id], payment: p.id, amount: r.amount, paid: r.paid },
                          "Ahorro restituido.",
                          true,
                        )
                      }
                    />
                  ))}
                  {!r.paid && (
                    <GhostButton
                      label="Eliminar movimiento"
                      onPress={() =>
                        confirm(
                          "¿Eliminar movimiento?",
                          r.description + " · " + money(r.amount) + ". Cambiará el saldo de Caja.",
                          "remove",
                          { ids: [r.id], amount: r.amount, paid: r.paid },
                          "Movimiento eliminado.",
                          true,
                        )
                      }
                    />
                  )}
                </Card>
              ))}
            </>
          )}
        </>
      ) : (
        <>
          {simulation && (
            <>
              <Note>
                Estos ajustes afectan a la proyección de intereses. El efectivo y el capital disponible se
                conservan.
              </Note>
              <Segmented<"collected" | "planned">
                value={target}
                onChange={setTarget}
                options={[
                  { value: "collected", label: "Cobrados" },
                  { value: "planned", label: "Proyectados" },
                ]}
              />
              <Segmented<"plus" | "minus">
                value={negative ? "minus" : "plus"}
                onChange={(v) => subtract(v === "minus")}
                options={[
                  { value: "plus", label: "Sumar" },
                  { value: "minus", label: "Restar" },
                ]}
              />
            </>
          )}
          <Field label="Monto">
            <TextBox value={amount} onChangeText={type} keyboardType="decimal-pad" placeholder="$ 0,00" />
          </Field>
          <Field label={simulation ? "Motivo" : "Concepto"}>
            <TextBox
              value={description}
              onChangeText={write}
              maxLength={240}
              placeholder={
                simulation ? "Motivo del ajuste" : op === "in" ? "Ej. Donación" : "Ej. Compra de materiales"
              }
            />
          </Field>
          <Field label="Fecha">
            <DateField value={day} onChange={choose} today={today} min={limits.from} max={limits.to} />
          </Field>
          {op === "out" && (
            <>
              <Row>
                <Text style={[s.label, { flex: 1 }]}>Se debe devolver al grupo</Text>
                <Switch value={recoverable} onValueChange={toggle} />
              </Row>
              <GhostButton
                label={owner?.name || (recoverable ? "Elegir responsable" : "Asignar responsable (opcional)")}
                onPress={() => go("owner")}
              />
              {owner && !recoverable && (
                <GhostButton label="Quitar responsable" onPress={() => assign(undefined)} />
              )}
            </>
          )}
          <PrimaryButton
            label={simulation ? "Guardar ajuste" : titles[op]}
            disabled={!valid}
            busy={busy}
            onPress={save}
          />
          {simulation && (
            <>
              <Text style={s.label}>Ajustes del ciclo</Text>
              {!adjustments ? (
                !error && <ActivityIndicator />
              ) : !adjustments.length ? (
                <Text style={s.small}>Sin ajustes registrados.</Text>
              ) : (
                adjustments.map((r) => (
                  <Card key={r.id}>
                    <Text style={s.label}>
                      {r.description} · {money(r.amount)}
                    </Text>
                    <Text style={s.small}>
                      {date(r.day)} · {r.target === "collected" ? "Cobrados" : "Proyectados"}
                    </Text>
                    <GhostButton
                      label="Eliminar ajuste"
                      onPress={() =>
                        confirm(
                          "¿Eliminar ajuste?",
                          r.description + " · " + money(r.amount),
                          "remove-adjustment",
                          { id: r.id },
                          "Ajuste eliminado.",
                          true,
                        )
                      }
                    />
                  </Card>
                ))
              )}
            </>
          )}
        </>
      )}
      <SomaDialog spec={dialog} onClose={() => ask(null)} />
    </Sheet>
  );
}
