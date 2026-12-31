import { accessLost } from "./usePanelRead";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { api, ApiError } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { money } from "../member/format";
import { Bar, Divider, Eyebrow, Row, s } from "../member/ui";
import type { Session } from "../api";
import { notifyGroupDenial } from "./groupAccess";
import { loanFunding, type LoanShare } from "./loanFunding";

const dollars = (cents: number) => money(cents / 100);
type Result = ReturnType<typeof loanFunding>;

function Amount({ label, cents }: { label: string; cents: number }) {
  return (
    <Row>
      <Text style={[s.text, { flex: 1 }]}>{label}</Text>
      <Text style={s.label}>{dollars(cents)}</Text>
    </Row>
  );
}

function FundingSummary({ data, activity }: { data: Result; activity?: ActivityTotals }) {
  const [expanded, expand] = useState("");
  const [limit, more] = useState(5);
  if (data.status !== "ready") return (
    <Text style={s.small}>{data.status === "missing"
      ? "Sin reparto de financiación registrado."
      : "El reparto no coincide con la operación. Actualiza la vista para revisarlo."}</Text>
  );
  const progress = 100 * data.returned / data.funded;
  return (
    <>
      {!activity && <View style={{ gap: 10, padding: 14, backgroundColor: brand.paper, borderRadius: 16 }}>
        <Amount label="Capital recuperado" cents={data.returned} />
        <Bar pct={progress} color={brand.forest} track={brand.line} height={8} />
        <Amount label="Por recuperar" cents={data.remaining} />
        <Divider />
        <Amount label="Intereses cobrados" cents={data.interest} />
        <Text style={s.small}>Sin multas. Los intereses no reducen el capital pendiente.</Text>
      </View>}
      <Eyebrow>Origen del dinero</Eyebrow>
      {data.sources.map(source => {
        const open = expanded === source.bucket;
        return (
          <View key={source.bucket} style={{ gap: 10 }}>
            <Tap accessibilityRole="button" accessibilityState={{ expanded: open }}
              onPress={() => { expand(open ? "" : source.bucket); more(5); }}
              style={[s.row, { minHeight: 44 }]}>
              <Text style={[s.label, { flex: 1 }]}>{source.label}</Text>
              <Text style={s.amount}>{dollars(source.funded)}</Text>
              <Ionicons name={open ? "chevron-up" : "chevron-down"} size={17} color={brand.forest} />
            </Tap>
            {open && <>
              <Amount label="Capital recuperado" cents={source.returned} />
              <Amount label={activity?.archived ? "Pérdida" : "Por recuperar"} cents={source.funded - source.returned} />
              <Amount label={activity ? "Ganancia" : "Intereses cobrados"} cents={source.interest} />
              {source.bucket !== "soma" && <>
                <Eyebrow>Aportes utilizados</Eyebrow>
                {source.shares.slice(0, limit).map((share, i) => (
                  <View key={i} style={{ gap: 4 }}>
                    <Row>
                      <Text style={[s.label, { flex: 1 }]}>{share.name}</Text>
                      <Text style={s.label}>{money(share.funded)}</Text>
                    </Row>
                    <Text style={s.small}>Recuperado {money(share.capitalReturned)} · {activity ? "Ganancia" : "Interés"} {money(share.earned)}</Text>
                  </View>
                ))}
                {source.shares.length > limit && (
                  <Tap accessibilityRole="button" onPress={() => more(limit + 5)} style={{ paddingVertical: 12 }}>
                    <Text style={s.label}>Ver más aportes</Text>
                  </Tap>
                )}
              </>}
            </>}
            <Divider />
          </View>
        );
      })}
    </>
  );
}

type ActivityTotals = { archived: boolean; recovered: number; gain: number };

export function LoanFundingDetail({ id, principal, context, activity, expected }: {
  activity?: ActivityTotals; expected?: { recovered: number; gain: number };
  id: string; principal: number; context: { version?: string; session: Session; slug: string; onSessionEnd: () => void };
}) {
  const { session, slug, onSessionEnd } = context;
  const section = activity ? "activities/" : "loans/";
  const { recovered, gain } = expected ?? activity ?? {};
  const [result, show] = useState<Result>();
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    api<LoanShare[]>("manage/fundings/" + section + id, session).then(rows => {
      if (active) fail(false);
      if (active) show(loanFunding(principal, rows, recovered === undefined || gain === undefined ? undefined : { recovered, gain }));
    }).catch(error => {
      if (!active) return;
      if (accessLost(error)) show(undefined);
      if (error instanceof ApiError && error.status === 401) onSessionEnd();
      else {
        if (error instanceof ApiError && error.status === 403) notifyGroupDenial(session, "manage/groups/" + slug);
        fail(true);
      }
    });
    return () => { active = false; };
  }, [session, slug, id, principal, attempt, onSessionEnd, recovered, gain, section, context.version]);

  const warning = failed && (
    <Tap accessibilityRole="button" onPress={() => { fail(false); retry(n => n + 1); }} style={{ paddingVertical: 12 }}>
      <Text style={s.small}>No se pudo consultar la financiación.</Text>
      <Text style={s.label}>Reintentar</Text>
    </Tap>
  );
  return result ? <>{warning}<FundingSummary data={result} activity={activity} /></> : warning ||
    <ActivityIndicator accessibilityLabel="Consultando financiación" color={brand.forest} />;
}
