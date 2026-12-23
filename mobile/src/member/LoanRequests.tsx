import { SuggestedLoans } from "./GroupResults";
import { sameLoanQuote, type LoanDraft, type LoanQuote as Quote } from "./loanDraft";
import { LoanEditor } from "./LoanEditor";
import { useEffect, useCallback, useRef, useState } from "react";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, display } from "../brand";
import Tap from "../components/Tap";
import { api } from "../api";
import { useSession } from "../sessionContext";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { BigMoney, Card, Eyebrow, Hero, Row, s } from "./ui";
import { FormError, GhostButton, PrimaryButton, Sheet } from "./finance/kit";
import { parseAmount } from "./finance/input";
import { money, periodName, plural } from "./format";
import type { MemberGroupView } from "./types";

type Requests = {
  eligibility: {
    canRequest: boolean;
    reason: string | null;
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

export function LoanRequests({ data, closing = false }: { data: MemberGroupView; closing?: boolean }) {
  const { session } = useSession();
  const previousPending = useRef<string | undefined>(undefined);
  const submitting = useRef(false);
  const [info, setInfo] = useState<Requests>();
  const [dialog, setDialog] = useState<SomaDialogSpec | null>(null);
  const [suggestions, showSuggestions] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<LoanDraft>({ amount: "", term: 1, reason: "" });
  const lastDraft = useRef(draft);
  const save = useCallback((value: LoanDraft) => {
    lastDraft.current = value;
  }, []);
  const { amount, term, reason } = draft;
  const [error, setError] = useState("");
  const [quote, setQuote] = useState<Quote>();
  const [notice, setNotice] = useState("");
  const path = "member/requests/" + data.group.id;
  const load = useCallback(async () => {
    if (!session || session.offline) return;
    try {
      const next = await api<Requests>(path, session);
      const resolved = next.requests.find((r) => r.id === previousPending.current && !r.pending);
      if (resolved) setNotice("Solicitud · " + resolved.label);
      previousPending.current = next.requests.find((r) => r.pending)?.id;
      setInfo(next);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron consultar las solicitudes.");
    }
  }, [path, session]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const rules = info?.eligibility;
  async function submit(action: "preview" | "create" | "cancel", id?: string, request = draft) {
    if (!session || session.offline || submitting.current) return;
    submitting.current = true;
    Keyboard.dismiss();
    setError("");
    setBusy(true);
    try {
      const body = {
        amount: parseAmount(request.amount),
        termMonths: request.term,
        reason: request.reason.trim(),
        proposal: request.proposal,
      };
      if (action === "preview") {
        setDraft(request);
        setQuote(await api<Quote>(path + "/preview", session, body));
        return;
      }
      if (action === "create") {
        const current = await api<Quote>(path + "/preview", session, body);
        if (!quote || !sameLoanQuote(quote, current)) {
          setQuote(current);
          setError("El plan de pagos cambió. Revisa las nuevas cuotas antes de enviar.");
          return;
        }
        await api(path, session, body);
      } else await api(`member/requests/${id}/cancel`, session, {});
      setNotice(action === "create" ? "Solicitud enviada a la administración." : "Solicitud cancelada.");
      setOpen(false);
      setQuote(undefined);
      setDraft({ amount: "", term: 1, reason: "" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo completar la operación.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <Card>
      <Eyebrow>{closing ? "Simular el efecto de un préstamo" : "Solicitudes de préstamo"}</Eyebrow>
      {closing && <Text style={s.small}>La simulación no mueve dinero. Solo se enviará una solicitud si la confirmas.</Text>}
      {session?.offline ? (
        <Text style={s.text}>Conéctate para consultar tus solicitudes.</Text>
      ) : rules?.canRequest ? (
        <PrimaryButton
          label={closing ? "Simular cuotas y cierre" : "Solicitar préstamo"}
          onPress={() => {
            setNotice("");
            setError("");
            const next = { ...draft, proposal: undefined };
            save(next);
            setDraft(next);
            setOpen(true);
          }}
        />
      ) : (
        <Text style={s.text}>{rules?.reason || (error ? "" : "Consultando condiciones…")}</Text>
      )}
      {session && !session.offline && rules?.canRequest && !data.closeout && (
        <>
          <GhostButton
            label={suggestions ? "Ocultar propuestas" : "Consultar propuestas"}
            onPress={() => showSuggestions(!suggestions)}
          />
          {suggestions && (
            <SuggestedLoans
              id={data.group.id}
              session={session}
              choose={(o) => {
                if (o.termMonths > rules.maxTerm || (rules.maxAmount > 0 && o.amount > rules.maxAmount)) {
                  setError("La propuesta supera tus condiciones actuales. Actualiza las solicitudes.");
                  return;
                }
                setError("");
                setQuote(undefined);
                const next = {
                  ...draft,
                  amount: String(o.amount),
                  term: o.termMonths,
                  proposal: { expiresAt: o.expiresAt, interest: o.interest, monthly: o.monthly },
                };
                save(next);
                setDraft(next);
                setOpen(true);
              }}
            />
          )}
        </>
      )}
      {!closing && data.loans.some((l) => l.remaining > 0) && (
        <GhostButton
          label="Enviar comprobante de pago"
          onPress={() => router.navigate(`/socio/${data.group.slug}/pagos`)}
        />
      )}
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={s.label}>
          {notice}
        </Text>
      )}
      {!!error && !open && (
        <>
          <FormError text={error} />
          <GhostButton label="Actualizar solicitudes" onPress={load} />
        </>
      )}
      {!closing && info?.requests.some((r) => r.pending) && (
        <GhostButton label="Actualizar estado" disabled={busy || session?.offline} onPress={load} />
      )}
      {!closing && info?.requests.map((r) => (
        <View key={r.id} style={{ gap: 6 }}>
          <View style={s.divider} />
          <Text style={s.small}>
            {new Date(r.date).toLocaleDateString("es-EC")} · {r.label}
          </Text>
          <Text style={s.label}>
            {money(r.amount)} · {plural(r.term, "mes", "meses")}
          </Text>
          {!!r.detail && <Text style={s.text}>{r.detail}</Text>}
          {r.pending && (
            <GhostButton
              label="Cancelar solicitud"
              disabled={busy || session?.offline}
              onPress={() =>
                setDialog({
                  title: "¿Cancelar solicitud?",
                  message: `${data.group.name} · ${money(r.amount)}`,
                  actions: [
                    { label: "Sí, cancelar", tone: "danger", onPress: () => void submit("cancel", r.id) },
                    { label: "Conservar", tone: "cancel" },
                  ],
                })
              }
            />
          )}
        </View>
      ))}
      <SomaDialog spec={dialog} onClose={() => setDialog(null)} />
      {open && rules && (
        <Sheet
          visible
          title={quote ? "Revisa tu préstamo" : closing ? "Simular préstamo" : "Solicitar préstamo"}
          subtitle={data.group.name}
          busy={busy}
          onClose={() => {
            setDraft(lastDraft.current);
            setOpen(false);
            setQuote(undefined);
            setError("");
          }}
        >
          {draft.proposal && quote && <Text style={s.small}>Propuesta válida hasta {new Date(draft.proposal.expiresAt).toLocaleString("es-EC")}</Text>}
          {quote ? (
            <>
              <Hero style={st.summary}>
                <Eyebrow light>Monto solicitado</Eyebrow>
                <BigMoney value={parseAmount(amount)!} light size={38} />
                <View style={st.line} />
                <Row style={{ flexWrap: "wrap" }}>
                  <View style={st.metric}>
                    <Text style={s.heroText}>Interés estimado</Text>
                    <Text style={st.figure}>{money(quote.totalInterest)}</Text>
                  </View>
                  <View style={st.metric}>
                    <Text style={s.heroText}>Total a devolver</Text>
                    <Text style={st.figure}>{money(quote.total)}</Text>
                  </View>
                </Row>
              </Hero>
              <View style={st.schedule}>
                <Row>
                  <Text style={[s.label, { flex: 1 }]}>Plan de pagos</Text>
                  <Tap
                    accessibilityRole="button"
                    accessibilityLabel="Modificar monto y plazo"
                    style={st.edit}
                    disabled={busy}
                    onPress={() => setQuote(undefined)}
                  >
                    <Ionicons name="pencil-outline" size={16} color={brand.forest} />
                    <Text style={st.editLabel}>Modificar</Text>
                  </Tap>
                </Row>
                {quote.rows.map((row, index) => {
                  const month = periodName(row.period);
                  return (
                    <Row key={row.period} style={st.installment}>
                      <View style={st.number}>
                        <Text style={st.editLabel}>{index + 1}</Text>
                      </View>
                      <Text style={[s.text, { flex: 1 }]}>
                        {month.charAt(0).toUpperCase() + month.slice(1)}
                      </Text>
                      <Text style={s.amount}>{money(row.total)}</Text>
                    </Row>
                  );
                })}
              </View>
              {!data.closeout && (
                <ClosingImpact
                  key={JSON.stringify(quote.rows)}
                  path={path}
                  amount={parseAmount(amount)!}
                  termMonths={term}
                  cost={quote.totalInterest}
                />
              )}
              {!!reason.trim() && <Text style={s.text}>{reason.trim()}</Text>}
              <Text style={s.small}>
                La administración revisará tu solicitud y podrá ajustar el monto o el plazo.
              </Text>
              {!!error && <FormError text={error} />}
              <PrimaryButton label="Enviar solicitud" busy={busy} onPress={() => submit("create")} />
            </>
          ) : (
            <LoanEditor
              initial={draft}
              rules={rules}
              busy={busy}
              save={save}
              onPreview={(value) => submit("preview", undefined, value)}
            />
          )}
          {!!error && !quote && <FormError text={error} />}
        </Sheet>
      )}
    </Card>
  );
}

const st = StyleSheet.create({
  summary: { padding: 18, gap: 4, borderRadius: 22 },
  line: { height: 1, backgroundColor: "rgba(255,255,255,0.24)", marginVertical: 6 },
  metric: { flexGrow: 1, flexBasis: 120, gap: 2 },
  figure: { fontFamily: display, fontSize: 22, color: "#FFFFFF" },
  schedule: { backgroundColor: "#FFFFFF", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 4 },
  installment: {
    minHeight: 52,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: brand.line,
    paddingVertical: 9,
  },
  number: {
    backgroundColor: brand.goldWash,
    width: 29,
    height: 29,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  edit: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 48 },
  editLabel: { fontSize: 14, color: brand.forest, fontWeight: "700" },
});
