import { reuseRequests } from "./groupVisits";
import { GroupAccount } from "./useMemberGroup";
import { accessLost } from "../manage/usePanelRead";
import { SuggestedLoans } from "./GroupResults";
import { loanRequestBody, loanQuoteKey, sameLoanQuote, type LoanDraft, type LoanQuote as Quote } from "./loanDraft";
import { LoanEditor } from "./LoanEditor";
import { useContext, useEffect, useCallback, useRef, useState } from "react";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, display } from "../brand";
import Tap from "../components/Tap";
import { api } from "../api";
import { useSession } from "../sessionContext";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { BigMoney, Card, Eyebrow, Hero, Row, s } from "./ui";
import { FormError, GhostButton, PrimaryButton, Sheet } from "./finance/kit";
import { parseAmount } from "./finance/input";
import { longDay, money, periodName, plural } from "./format";
import type { MemberGroupView } from "./types";

type Requests = {
  eligibility: {
    canRequest: boolean;
    reason: string | null;
    minAmount: number;
    maxTerm: number;
    maxAmount: number;
    interestRate: number;
  };
  requests: {
    id: string;
    amount: number;
    term: number;
    date: string;
    pending: boolean;
    status: string;
    rate: number;
    approved?: { amount: number; term: number; rate?: number | null };
    label: string;
    detail: string | null;
  }[];
};


function ClosingImpact({
  path,
  amount,
  termMonths,
  cost,
}: {
  path: string;
  amount: number;
  termMonths: number;
  cost: number;
}) {
  const { session } = useSession();
  const [difference, set] = useState<number | null | undefined>();
  useEffect(() => {
    if (!session || session.offline) return;
    let active = true;
    void api<{ cost: number; difference: number } | null>(path + "/impact", session, { amount, termMonths })
      .then((data) => {
        if (active) set(data && data.cost === cost ? data.difference : null);
      })
      .catch(() => {
        if (active) set(null);
      });
    return () => {
      active = false;
    };
  }, [path, session, amount, termMonths, cost]);
  if (!session || session.offline) return null;
  if (difference === undefined) return <Text style={s.small}>Estimando el efecto en tu cierre…</Text>;
  if (difference === null)
    return <Text style={s.small}>No hay una estimación del reparto para este préstamo.</Text>;
  return (
    <View style={{ backgroundColor: brand.goldWash, padding: 14, borderRadius: 16, gap: 6 }}>
      <Text style={s.label}>Efecto estimado en tus intereses</Text>
      <Text style={s.text}>
        {difference === 0
          ? "El aumento del reparto cubriría justo el costo del préstamo."
          : difference > 0
            ? "Tras descontar el costo del préstamo, el resultado estimado sería " +
              money(difference) +
              " mayor que sin pedirlo."
            : "Tras descontar el costo del préstamo, el resultado estimado sería " +
              money(Math.abs(difference)) +
              " menor que sin pedirlo."}{" "}
        La estimación puede cambiar.
      </Text>
    </View>
  );
}

const blank: LoanDraft = { amount: "", term: 1, reason: "" };
type RequestItem = Requests["requests"][number];

function terms(value: { amount: number; term: number; rate?: number | null }) {
  return [money(value.amount), plural(value.term, "mes", "meses"),
    value.rate != null ? value.rate + "% mensual" : null].filter(Boolean).join(" · ");
}

function RequestStatus({ item }: { item: RequestItem }) {
  const approved = item.approved;
  const changed = approved && (approved.amount !== item.amount || approved.term !== item.term ||
    (approved.rate != null && approved.rate !== item.rate));
  const color = item.pending ? "#845200" : item.status === "rejected" ? "#A33223" : brand.forest;
  return (
    <View style={{ gap: 6 }}>
      <Row>
        <Ionicons name={item.pending ? "time-outline" : approved ? "checkmark-circle" : "information-circle-outline"} size={21} color={color} />
        <Text style={[s.label, { flex: 1, color }]}>{item.label}</Text>
        <Text style={s.small}>{new Date(item.date).toLocaleDateString("es-EC", { timeZone: "America/Guayaquil" })}</Text>
      </Row>
      {changed && <Text style={s.small}>Pediste {terms(item)}</Text>}
      <Text style={s.label}>{changed ? "Se aprobó " : ""}{terms(approved ?? item)}</Text>
      {item.pending ? <Text style={s.small}>La administración está revisando tu solicitud.</Text>
        : !approved && !!item.detail && <Text style={s.text}>{item.detail}</Text>}
    </View>
  );
}

// Se monta por monto, plazo y propuesta. Editar el motivo no reinicia el cálculo.
function LivePlan({ draft, path, busy, onSend }: {
  draft: LoanDraft; path: string; busy: boolean;
  onSend: (draft: LoanDraft, quote: Quote, changed: (quote: Quote) => void) => Promise<void>;
}) {
  const { session } = useSession();
  const [quote, setQuote] = useState<Quote>();
  const [error, fail] = useState("");
  const [impact, toggle] = useState(false);
  const [retry, reload] = useState(0);
  const { amount, term, proposal } = draft;
  useEffect(() => {
    if (!session || session.offline) return;
    let active = true;
    const timer = setTimeout(() => {
      void api<Quote>(path + "/preview", session, loanRequestBody({ amount, term, proposal, reason: "" }))
        .then(result => { if (active) setQuote(result); })
        .catch(e => { if (active) fail(e instanceof Error ? e.message : "No se pudieron calcular las cuotas."); });
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [path, session, amount, term, proposal, retry]);
  if (!session || session.offline) return <Text style={s.small}>Conéctate para calcular las cuotas.</Text>;
  if (!quote) return error ? (
    <>
      <FormError text={error} />
      <GhostButton label="Volver a calcular" onPress={() => { fail(""); reload(n => n + 1); }} />
    </>
  ) : <Text accessibilityLiveRegion="polite" style={s.small}>Calculando tus cuotas…</Text>;
  const first = quote.rows[0];
  if (!first) return <FormError text="No hay cuotas disponibles para este plazo." />;
  const send = async () => {
    fail("");
    try {
      await onSend(draft, quote, current => {
        setQuote(current);
        toggle(false);
        fail("Las condiciones cambiaron. Revisa las nuevas cuotas antes de enviar.");
      });
    } catch (e) {
      fail(e instanceof Error ? e.message : "No se pudo enviar. Consulta el estado antes de volver a intentarlo.");
    }
  };
  return (
    <>
      <Hero dots={false} style={{ padding: 18, gap: 8 }}>
        <Eyebrow light>{term === 1 ? "Cuota única" : "Primera cuota"}</Eyebrow>
        <BigMoney light value={first.total} size={34} />
        <Text style={s.heroText}>{first.dueDay ? "Vence el " + longDay(first.dueDay) + " de " + first.dueDay.slice(0, 4) : periodName(first.period)}</Text>
        {quote.rate != null && <Text style={s.heroText}>{quote.rate}% mensual</Text>}
        <View style={st.line} />
        <Row>
          <View style={{ flex: 1 }}>
            <Text style={s.heroText}>Interés total</Text>
            <Text style={st.figure}>{money(quote.totalInterest)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.heroText}>A devolver</Text>
            <Text style={st.figure}>{money(quote.total)}</Text>
          </View>
        </Row>
      </Hero>
      {quote.rows.length > 1 && <View>
        <Text style={s.label}>Calendario estimado</Text>
        {quote.rows.map((row, index) => (
          <Row key={row.period} style={st.installment}>
            <View style={st.number}><Text style={st.editLabel}>{index + 1}</Text></View>
            <Text style={[s.text, { flex: 1 }]}>{row.dueDay ? longDay(row.dueDay) : periodName(row.period)}</Text>
            <Text style={s.amount}>{money(row.total)}</Text>
          </Row>
        ))}
      </View>}
      <Tap accessibilityRole="button" accessibilityState={{ expanded: impact }} onPress={() => toggle(!impact)}
        style={[s.row, { minHeight: 46 }]}>
        <Ionicons name="trending-up" size={20} color={brand.forest} />
        <Text style={[s.label, { flex: 1 }]}>¿Cómo afecta a mi reparto?</Text>
        <Ionicons name={impact ? "chevron-up" : "chevron-down"} size={20} color={brand.forest} />
      </Tap>
      {impact && <ClosingImpact path={path} amount={parseAmount(amount)!} termMonths={term} cost={quote.totalInterest} />}
      <Text style={s.small}>La administración puede ajustar el monto o el plazo. La tasa y las fechas se fijan al aprobar.</Text>
      {!!error && <FormError text={error} />}
      <PrimaryButton label={"Enviar solicitud de " + money(parseAmount(amount)!)} busy={busy} onPress={send} />
    </>
  );
}

export function LoanRequests({ data, refreshVersion, onResolved }: {
  data: MemberGroupView; refreshVersion: number; onResolved: () => void;
}) {
  const { session } = useSession();
  const { visits } = useContext(GroupAccount);
  const lastPull = useRef(refreshVersion);
  const [info, setInfo] = useState<Requests>();
  const [awaiting, waitForRead] = useState(false);
  const [open, setOpen] = useState(false);
  const [history, showHistory] = useState(0);
  const [suggestions, showSuggestions] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, fail] = useState("");
  const [dialog, setDialog] = useState<SomaDialogSpec | null>(null);
  const draft = useRef(blank);
  const [initial, setInitial] = useState(blank);
  const submitting = useRef(false);
  const generation = useRef(0);
  const lastPending = useRef<string | undefined>(undefined);
  const refresh = useRef(onResolved);
  useEffect(() => { refresh.current = onResolved; }, [onResolved]);
  const path = "member/requests/" + data.group.id;
  const load = useCallback(async (returning = false) => {
    if (!session || session.offline) return;
    const id = ++generation.current;
    try {
      const read = () => api<Requests>(path, session);
      const reuse = returning && reuseRequests(visits?.peek<Requests>(path, session));
      const next = await (visits ? visits.read(path, session, reuse, read) : read());
      if (generation.current !== id) return;
      const resolved = next.requests.find(r => r.id === lastPending.current && !r.pending);
      if (resolved) setNotice("");
      if (resolved?.approved) refresh.current();
      lastPending.current = next.requests.find(r => r.pending)?.id;
      setInfo(next);
      waitForRead(false);
      fail("");
    } catch (e) {
      if (generation.current !== id) return;
      if (accessLost(e)) setInfo(undefined);
      fail(e instanceof Error ? e.message : "No se pudieron consultar las solicitudes.");
    }
  }, [path, session, visits]);
  useFocusEffect(useCallback(() => {
    const manual = lastPull.current !== refreshVersion;
    lastPull.current = refreshVersion;
    if (manual) setNotice("");
    void load(!manual);
    return () => { generation.current++; };
  }, [load, refreshVersion]));
  const disabled = data.group.loansEnabled === false;
  const rules = disabled ? undefined : info?.eligibility;
  const pending = info?.requests.find(r => r.pending);
  const resolved = info?.requests.filter(r => !r.pending) ?? [];
  const prior = pending ? resolved : resolved.slice(1);
  const start = (value: LoanDraft) => {
    draft.current = value;
    setInitial(value);
    setNotice("");
    fail("");
    showSuggestions(false);
    setOpen(true);
  };
  const send = async (request: LoanDraft, quote: Quote, changed: (quote: Quote) => void) => {
    if (!session || session.offline || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    Keyboard.dismiss();
    try {
      const body = loanRequestBody(request);
      const current = await api<Quote>(path + "/preview", session, body);
      if (!sameLoanQuote(quote, current)) {
        changed(current);
        return;
      }
      await api(path, session, { ...body, reason: request.reason.trim() });
      draft.current = blank;
      setOpen(false);
      waitForRead(true);
      setNotice("Solicitud enviada.");
      await load();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const cancel = async (id: string) => {
    if (!session || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      await api("member/requests/" + id + "/cancel", session, {});
      lastPending.current = undefined;
      setNotice("Solicitud cancelada.");
      waitForRead(true);
      await load();
    } catch (e) {
      fail(e instanceof Error ? e.message : "No se pudo cancelar.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  if (disabled && !pending && !resolved.length && !error) return null;
  if (session?.offline) return <Text style={s.small}>Conéctate para consultar tus solicitudes.</Text>;
  return (
    <Card>
      {!!notice && <Text accessibilityLiveRegion="polite" style={s.label}>{notice}</Text>}
      {awaiting ? (error ? null : <Text style={s.small}>Actualizando el estado…</Text>) : pending ? (
        <>
          <RequestStatus item={pending} />
          <Row>
            <GhostButton label="Actualizar" disabled={busy} onPress={() => void load()} />
            <Tap accessibilityRole="button" disabled={busy} style={st.edit} onPress={() => setDialog({
              title: "¿Cancelar solicitud?", message: data.group.name + " · " + terms(pending),
              actions: [
                { label: "Sí, cancelar", tone: "danger", onPress: () => void cancel(pending.id) },
                { label: "Conservar", tone: "cancel" },
              ],
            })}><Text style={{ color: "#A33223", fontWeight: "700" }}>Cancelar solicitud</Text></Tap>
          </Row>
        </>
      ) : rules?.canRequest ? (
        <>
          <Eyebrow>Nuevo préstamo</Eyebrow>
          <Text style={s.text}>{rules.interestRate}% mensual · Hasta {plural(rules.maxTerm, "mes", "meses")}</Text>
          <PrimaryButton label="Solicitar préstamo" disabled={busy} onPress={() => start({ ...draft.current, proposal: undefined })} />
          <Text style={s.small}>Revisa las cuotas antes de enviar.</Text>
          <GhostButton label={suggestions ? "Ocultar propuestas" : "Ver propuestas"} onPress={() => showSuggestions(!suggestions)} />
          {suggestions && session && <SuggestedLoans id={data.group.id} session={session} choose={o => {
            if (o.termMonths > rules.maxTerm || o.amount < rules.minAmount || (rules.maxAmount > 0 && o.amount > rules.maxAmount)) {
              fail("La propuesta supera las condiciones actuales. Actualiza las solicitudes.");
              return;
            }
            start({ ...draft.current, amount: String(o.amount), term: o.termMonths,
              proposal: { expiresAt: o.expiresAt, interest: o.interest, monthly: o.monthly } });
          }} />}
        </>
      ) : rules ? (
        <Row>
          <Ionicons name="information-circle-outline" size={22} color={brand.muted} />
          <Text style={[s.small, { flex: 1 }]}>{rules.reason || "No puedes solicitar un préstamo en este momento."}</Text>
        </Row>
      ) : !disabled && !error ? <Text style={s.small}>Consultando condiciones…</Text> : null}
      {!!error && <><FormError text={error} /><GhostButton label="Actualizar solicitudes" onPress={() => void load()} /></>}
      {!pending && resolved.length > 0 && <RequestStatus item={resolved[0]} />}
      {prior.length > 0 && (
        <>
          <GhostButton label={history ? "Ocultar anteriores" : "Solicitudes anteriores"} onPress={() => showHistory(history ? 0 : 12)} />
          {prior.slice(0, history).map(item => <RequestStatus key={item.id} item={item} />)}
          {history > 0 && history < prior.length && (
            <GhostButton label={"Ver más · " + history + " de " + prior.length} onPress={() => showHistory(n => n + 12)} />
          )}
        </>
      )}
      <SomaDialog spec={dialog} onClose={() => setDialog(null)} />
      {open && rules?.canRequest && !pending && <Sheet visible title="Solicitar préstamo" subtitle={data.group.name} busy={busy}
        onClose={() => setOpen(false)}>
        <LoanEditor initial={initial} rules={rules} busy={busy} save={value => { draft.current = value; }}
          plan={value => <LivePlan key={loanQuoteKey(value)} draft={value} path={path} busy={busy} onSend={send} />} />
      </Sheet>}
    </Card>
  );
}

const st = StyleSheet.create({
  line: { height: 1, backgroundColor: "rgba(255,255,255,0.24)", marginVertical: 6 },
  figure: { fontFamily: display, fontSize: 21, color: "#FFFFFF" },
  installment: { minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: brand.line },
  number: { backgroundColor: brand.goldWash, width: 29, height: 29, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  edit: { flexShrink: 1, justifyContent: "center", minHeight: 48 },
  editLabel: { fontSize: 14, color: brand.forest, fontWeight: "700" },
});
