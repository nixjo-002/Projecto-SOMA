import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Text, View } from "react-native";
import { api, ApiError, type Session } from "../api";
import { money, periodName, shortDay, monthShort } from "../member/format";
import { Field, FormError, GhostButton, Note, PrimaryButton, Sheet, TextBox, k as sheetStyles } from "../member/finance/kit";
import { Card, Row, s } from "../member/ui";
import { ReviewSheet, type Loan } from "./ReviewSheet";
import { decimal } from "./activityDraft";
import { loanStatus } from "./portfolio";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";

type Change = {
  id: string;
  name: string;
  requester: string;
  status: string;
  months: number;
  total: number;
  interest: number;
  capital: number;
  extra: number;
  schedule: { period: string; capital: number; interest: number }[];
};
type Request = Loan & {
  status: string;
  day: string;
  note?: string;
  reason?: string;
  approved?: number;
  term?: number;
};
export type Queue = { groupId: string; changes: Change[]; requests: Request[] };
const title = (c: Change) =>
  c.months
    ? "Ampliar a " + c.months + " cuotas"
    : c.status === "approved"
      ? "Cobro pendiente"
      : "Liquidación anticipada";
const dollars = (v: number) => money(v / 100);
type Props = { session: Session; end: () => void };
export function PortfolioRequests({
  session,
  slug,
  end,
  data,
  done,
  initial,
  blocked = false,
}: { blocked?: boolean; slug: string; data: Queue; done: (message: string) => void; initial?: string | null } & Props) {
  const [item, open] = useState(data.requests.find((r) => r.id === initial && r.status === "pending"));
  const [change, select] = useState<Change>();
  const [received, write] = useState("");
  const [error, fail] = useState("");
  const [busy, working] = useState(false);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const [changeLimit, moreChanges] = useState(12);
  const [pendingLimit, morePending] = useState(12);
  const [historyLimit, setHistoryLimit] = useState(0);
  const lock = useRef(false);
  const collect = change?.status === "approved";
  const cents = Math.round(decimal(received) * 100);
  async function decide(action: string) {
    if (!change || lock.current) return;
    lock.current = true;
    working(true);
    fail("");
    try {
      await api("manage/loan-changes/" + data.groupId, session, {
        id: change.id,
        action,
        received: action === "collect" ? cents : undefined,
      });
      select(undefined);
      done(
        action === "reject"
          ? "Solicitud rechazada."
          : action === "collect"
            ? "Liquidación registrada."
            : "Cambio aprobado.",
      );
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end();
      else fail(e instanceof Error ? e.message : "Actualiza las solicitudes.");
    } finally {
      lock.current = false;
      working(false);
    }
  }
  function confirm(reject = false) {
    if (!change) return;
    const action = reject ? "reject" : collect ? "collect" : "approve";
    ask({
      title: reject
        ? "¿Rechazar la solicitud?"
        : collect
          ? "¿Registrar el cobro y liquidar?"
          : change.months
            ? "¿Actualizar las cuotas?"
            : "¿Autorizar la liquidación?",
      message: change.name + " · " + title(change),
      details: [{ label: "Total", value: dollars(change.total) }],
      tone: reject ? "danger" : "forest",
      actions: [
        {
          label: reject ? "Rechazar" : collect ? "Registrar cobro" : "Aprobar",
          tone: reject ? "danger" : "primary",
          onPress: () => void decide(action),
        },
        { label: "Cancelar", tone: "cancel" },
      ],
    });
  }
  const pending = data.requests.filter((r) => r.status === "pending");
  const prior = data.requests.filter((r) => r.status !== "pending");
  return (
    <>
      {!pending.length && !data.changes.length && <Note>No hay solicitudes pendientes.</Note>}
      {data.changes.slice(0, changeLimit).map((c) => (
        <Card key={c.id}>
          <Text style={s.label}>{c.name}</Text>
          <Text style={s.small}>
            {title(c)} · {dollars(c.total)}
          </Text>
          <GhostButton
            label="Revisar cambio"
            disabled={blocked}
            onPress={() => {
              select(c);
              write("");
              fail("");
            }}
          />
        </Card>
      ))}
      {data.changes.length > changeLimit && (
        <GhostButton label={"Ver más cambios · " + changeLimit + " de " + data.changes.length}
          onPress={() => moreChanges(n => n + 12)} />
      )}
      {pending.slice(0, pendingLimit).map((r) => (
        <Card key={r.id}>
          <Text style={s.label}>{r.name}</Text>
          <Text style={s.small}>
            {money(r.amount)} · {r.months} meses · {shortDay(r.day)}
          </Text>
          <GhostButton disabled={blocked} label="Revisar solicitud" onPress={() => open(r)} />
        </Card>
      ))}
      {pending.length > pendingLimit && (
        <GhostButton label={"Ver más pendientes · " + pendingLimit + " de " + pending.length}
          onPress={() => morePending(n => n + 12)} />
      )}
      {!!prior.length && (
        <GhostButton
          label={historyLimit ? "Ocultar historial" : "Solicitudes anteriores · " + prior.length}
          onPress={() => setHistoryLimit(historyLimit ? 0 : 12)}
        />
      )}
      {prior.slice(0, historyLimit).map((r) => (
        <Card key={r.id}>
          <Text style={s.label}>{r.name}</Text>
          <Text style={s.small}>
            {loanStatus(r.status)} · {shortDay(r.day)} · {money(r.approved ?? r.amount)} a {r.term ?? r.months}{" "}
            meses
          </Text>
          {!!r.note && <Text style={s.small}>{r.note}</Text>}
        </Card>
      ))}
      {historyLimit > 0 && historyLimit < prior.length && (
        <GhostButton
          label={"Ver más solicitudes · " + historyLimit + " de " + prior.length}
          onPress={() => setHistoryLimit(limit => limit + 12)}
        />
      )}
      {item && (
        <ReviewSheet
          items={[item]}
          session={session}
          slug={slug}
          onClose={() => open(undefined)}
          onDone={(_, message) => {
            open(undefined);
            done(message);
          }}
          onSessionEnd={end}
        />
      )}
      {change && (
        <Sheet
          visible
          fullHeight
          title={title(change)}
          subtitle={change.name}
          onClose={() => select(undefined)}
          busy={busy}
        >
          {change.requester !== change.name && <Text style={s.small}>Solicitado por {change.requester}</Text>}
          <Text style={s.title}>{dollars(change.total)}</Text>
          <Text style={s.small}>
            Capital {dollars(change.capital)} · Interés {dollars(change.interest)}
          </Text>
          {change.extra !== 0 && (
            <Text style={s.small}>Diferencia frente al plan actual · {dollars(change.extra)}</Text>
          )}
          {change.schedule?.map((r) => (
            <Row key={r.period}>
              <Text style={s.label}>{periodName(r.period)}</Text>
              <Text style={s.label}>{dollars(r.capital + r.interest)}</Text>
            </Row>
          ))}
          {collect ? (
            <Field label="Monto recibido" hint={"Debe coincidir con " + dollars(change.total)}>
              <TextBox value={received} onChangeText={write} keyboardType="decimal-pad" placeholder="$ 0,00" />
            </Field>
          ) : (
            !change.months && (
              <Note>
                Autorizar permite registrar el cobro después. La deuda sigue abierta hasta recibir el dinero.
              </Note>
            )
          )}
          <FormError text={error} />
          <PrimaryButton
            label={
              collect
                ? "Registrar cobro y liquidar"
                : change.months
                  ? "Aprobar nuevo plazo"
                  : "Autorizar liquidación"
            }
            busy={busy}
            disabled={collect && cents !== change.total}
            onPress={() => confirm()}
          />
          <GhostButton label="Rechazar" disabled={busy} onPress={() => confirm(true)} />
          <SomaDialog spec={dialog} onClose={() => ask(null)} />
        </Sheet>
      )}
    </>
  );
}
type Goal = {
  available: boolean;
  reason?: string;
  thresholdPercent: number;
  members: {
    userId: string;
    fullName: string;
    goal: number;
    attributed: number;
    ownPaid: number;
    ownPending: number;
    gap: number;
    reaches: boolean;
    options: { amount: number; termMonths: number; monthly: number; interest: number }[];
  }[];
  cash: { monthIndex: number; base: number | null; withSuggestions: number | null }[];
};
export function LoanGoals({ path, session, end, close }: Props & { path: string; close: () => void }) {
  const [data, set] = useState<Goal>();
  const [error, fail] = useState("");
  const [selected, pick] = useState("");
  useEffect(() => {
    let live = true;
    api<Goal>(path + "goals", session)
      .then((d) => {
        if (live) set(d);
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) end();
        else fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [session, end, path]);
  return (
    <Sheet visible fullHeight listBody={!!data?.available && !error} title="Meta de intereses" onClose={close}>
      {error ? (
        <FormError text={error} />
      ) : !data ? (
        <ActivityIndicator />
      ) : !data.available ? (
        <Note>{data.reason || "La proyección aún no está disponible."}</Note>
      ) : (
        <FlatList
          data={data.members}
          keyExtractor={member => member.userId}
          extraData={selected}
          initialNumToRender={5}
          maxToRenderPerBatch={4}
          windowSize={5}
          contentContainerStyle={sheetStyles.body}
          ListHeaderComponent={
            <Note>
              La meta equivale al {data.thresholdPercent} % del interés atribuido a cada socio. Las sugerencias son
              estimaciones.
            </Note>
          }
          renderItem={({ item: m }) => (
            <Card>
              <Text style={s.label}>{m.fullName}</Text>
              <Text style={s.small}>
                Meta {money(m.goal)} · {m.reaches ? "Alcanzada" : "Faltan " + money(m.gap)}
              </Text>
              <Text style={s.small}>
                Pagado {money(m.ownPaid)} · Pendiente {money(m.ownPending)}
              </Text>
              {!!m.options?.length && (
                <GhostButton
                  label={selected === m.userId ? "Ocultar opciones" : "Ver sugerencias"}
                  onPress={() => pick(selected === m.userId ? "" : m.userId)}
                />
              )}
              {selected === m.userId &&
                m.options.map((r, i) => (
                  <View key={i}>
                    <Text style={s.label}>
                      {money(r.amount)} a {r.termMonths} meses
                    </Text>
                    <Text style={s.small}>
                      Cuota {money(r.monthly)} · Interés {money(r.interest)}
                    </Text>
                  </View>
                ))}
            </Card>
          )}
          ListFooterComponent={data.cash.length ? (
            <View style={{ gap: sheetStyles.body.gap }}>
              <Text style={s.label}>Caja proyectada · base y con sugerencias</Text>
              {data.cash.map((c) => (
                <Row key={c.monthIndex}>
                  <Text style={s.small}>{monthShort(c.monthIndex)}</Text>
                  <Text style={s.label}>
                    {c.base === null ? "—" : money(c.base)} ·{" "}
                    {c.withSuggestions === null ? "—" : money(c.withSuggestions)}
                  </Text>
                </Row>
              ))}
            </View>
          ) : null}
        />
      )}
    </Sheet>
  );
}
