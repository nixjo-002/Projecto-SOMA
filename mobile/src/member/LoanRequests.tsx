import { SuggestedLoans } from "./GroupResults";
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
import { Chips, Field, FormError, GhostButton, MoneyBox, PrimaryButton, Sheet, TextBox } from "./finance/kit";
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
type Quote = { total: number; totalInterest: number; rows: { period: string; total: number }[] };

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

export function LoanRequests({ data }: { data: MemberGroupView }) {
  const { session } = useSession();
  const previousPending = useRef<string | undefined>(undefined);
  const [info, setInfo] = useState<Requests>();
  const [dialog, setDialog] = useState<SomaDialogSpec | null>(null);
  const [suggestions, showSuggestions] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState("");
  const [term, setTerm] = useState(1);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [proposal, setProposal] = useState<{ expiresAt: string; interest: number; monthly: number }>();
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
  async function submit(action: "preview" | "create" | "cancel", id?: string) {
    if (!session || busy) return;
    Keyboard.dismiss();
    setError("");
    setBusy(true);
    try {
      const body = { amount: parseAmount(amount), termMonths: term, reason: reason.trim(), proposal };
      if (action === "preview") {
        setQuote(await api<Quote>(path + "/preview", session, body));
        return;
      }
      if (action === "create") await api(path, session, body);
      else await api(`member/requests/${id}/cancel`, session, {});
      setNotice(action === "create" ? "Solicitud enviada a la administración." : "Solicitud cancelada.");
      setOpen(false);
      setQuote(undefined);
      setAmount("");
      setReason("");
      setTerm(1);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo completar la operación.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <Eyebrow>Solicitudes de préstamo</Eyebrow>
      {session?.offline ? (
        <Text style={s.text}>Conéctate para consultar tus solicitudes.</Text>
      ) : rules?.canRequest ? (
        <PrimaryButton
          label="Solicitar préstamo"
          onPress={() => {
            setNotice("");
            setError("");
            setProposal(undefined);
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
                setProposal({ expiresAt: o.expiresAt, interest: o.interest, monthly: o.monthly });
                setAmount(String(o.amount));
                setTerm(o.termMonths);
                setOpen(true);
              }}
            />
          )}
        </>
      )}
      {data.loans.some((l) => l.remaining > 0) && (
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
      {info?.requests.some((r) => r.pending) && (
        <GhostButton label="Actualizar estado" disabled={busy || session?.offline} onPress={load} />
      )}
      {info?.requests.map((r) => (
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
          title={quote ? "Revisa tu préstamo" : "Solicitar préstamo"}
          subtitle={data.group.name}
          busy={busy}
          onClose={() => {
            setOpen(false);
            setQuote(undefined);
            setError("");
          }}
        >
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
                      <Text style={[s.text, { flex: 1 }]}>{month.charAt(0).toUpperCase() + month.slice(1)}</Text>
                      <Text style={s.amount}>{money(row.total)}</Text>
                    </Row>
                  );
                })}
              </View>
              {!data.closeout && (
                <ClosingImpact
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
              <PrimaryButton label="Enviar solicitud" busy={busy} onPress={() => submit("create")} />
            </>
          ) : (
            <View pointerEvents={busy ? "none" : "auto"} style={{ gap: 12 }}>
              <Field
                label="¿Cuánto necesitas?"
                hint={rules.maxAmount > 0 ? "Máximo " + money(rules.maxAmount) : undefined}
              >
                <MoneyBox
                  value={amount}
                  onChange={(value) => {
                    if (value !== amount) setProposal(undefined);
                    setAmount(value);
                  }}
                />
              </Field>
              <Field
                label={`Plazo · ${plural(term, "mes", "meses")}`}
                hint={`Interés mensual del ${rules.interestRate}%`}
              >
                <Chips
                  items={Array.from({ length: rules.maxTerm }, (_, i) => ({
                    key: String(i + 1),
                    label: String(i + 1),
                  }))}
                  selected={String(term)}
                  onPick={(v) => {
                    if (Number(v) !== term) setProposal(undefined);
                    setTerm(Number(v));
                  }}
                />
              </Field>
              <TextBox value={reason} onChangeText={setReason} maxLength={500} placeholder="Motivo (opcional)" />
              <PrimaryButton
                label="Simular cuotas"
                busy={busy}
                disabled={!parseAmount(amount)}
                onPress={() => submit("preview")}
              />
            </View>
          )}
          {!!error && <FormError text={error} />}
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
