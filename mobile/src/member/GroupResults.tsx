import React, { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { useSession } from "../sessionContext";
import { loadWithCopy, peekCopy } from "../offline/store";
import { sessionEndMessage } from "./useMemberGroup";
import { OfflineBanner } from "./parts";
import { Bar, Card, Hero, BigMoney, Eyebrow, s, Empty } from "./ui";
import { Chips, GhostButton, Sheet } from "./finance/kit";
import { money, shortDay, periodName } from "./format";
import type { MemberGroupView } from "./types";

type Amounts = Record<string, number>;
type Venture = { title: string; date: string | null; byBucket: Amounts; principal: number };
type Summary = {
  year: number;
  asOf: string;
  inflows: number;
  months: { period: string; amount: number }[];
  sources: Amounts;
  loans: Amounts;
  activities: Amounts;
  missing: number;
  books: boolean;
  audit?: {
    physical: number;
    management: number;
    payouts: number;
    unallocated: number;
    cash: Amounts;
    capitalDifference: number;
  };
  ventures?: (Venture & { kind: string; id: string; earned: number; capitalReturned: number })[];
};
type Position = {
  myFunded: number;
  myPercent: number;
  myCapitalReturned: number;
  myEarned: number;
  outstanding: number;
  recoveredPercent: number;
  recovered: boolean;
};
type Books = {
  enabled: boolean;
  inUse: number;
  earned: number;
  buckets: Record<string, Amounts>;
  ventures: (Venture & Position & { kind: string; positions: Record<string, Position> })[];
};
type Share = {
  name: string;
  bucketLabel: string;
  funded: number;
  percent: number;
  capitalReturned: number;
  earned: number;
};
type Option = { amount: number; termMonths: number; monthly: number; total: number; interest: number };
type Forecast = {
  available: boolean;
  basis: string;
  thresholdPercent: number;
  attributed: number;
  goal: number;
  gap: number;
  ownPaid: number;
  ownPending: number;
  payoutIfReach: number | null;
  payoutIfNot: number | null;
  options: Option[];
  expiresAt?: string;
};

function initialCopy<T>(session: Session, key: string) {
  const copy = peekCopy<T>(session.user.id, key);
  return copy ? { data: copy.data, savedAt: null } : undefined;
}

function Read<T>({
  session,
  path,
  cache,
  refresh = 0,
  children,
}: {
  session: Session;
  path: string;
  cache?: string;
  refresh?: number;
  children: (data: T) => React.ReactNode;
}) {
  const { signOut } = useSession();
  const [result, setResult] = useState<{ data: T; savedAt: number | null } | undefined>(() =>
    cache ? initialCopy<T>(session, cache) : undefined,
  );
  const [failed, fail] = useState(false);
  const [retry, again] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let current = true;
      fail(false);
      if (!cache || retry > 0) setResult(undefined);
      const task = cache
        ? loadWithCopy<T>(path, session, cache, (c) => {
            if (current && !refresh) setResult({ data: c.data, savedAt: null });
          })
        : api<T>(path, session).then((data) => ({ data, savedAt: null }));
      void task
        .then((value) => {
          if (current) setResult(value);
        })
        .catch((e) => {
          if (!current) return;
          setResult(undefined);
          fail(true);
          const reason = sessionEndMessage(e);
          if (reason) void signOut(reason);
        });
      return () => {
        current = false;
      };
    }, [session, path, cache, refresh, retry, signOut]),
  );
  if (failed)
    return (
      <Card>
        <Text style={s.text}>No se pudo consultar esta sección.</Text>
        <GhostButton label="Reintentar" onPress={() => again((n) => n + 1)} />
      </Card>
    );
  if (!result) return <Text style={s.text}>Consultando el grupo…</Text>;
  return (
    <>
      <OfflineBanner savedAt={result.savedAt} />
      {children(result.data)}
    </>
  );
}

function Lines({ values }: { values: Record<string, number | string> }) {
  return (
    <>
      {Object.entries(values).map(([label, v]) => (
        <View key={label} style={s.row}>
          <Text style={[s.text, { flex: 1 }]}>{label}</Text>
          <Text style={s.label}>{typeof v === "number" ? money(v) : v}</Text>
        </View>
      ))}
    </>
  );
}
function Detail({ title, value, children }: { title: string; value?: number; children: React.ReactNode }) {
  const [open, toggle] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Tap
        style={[s.row, { minHeight: 46 }]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => toggle(!open)}
      >
        <Text style={[s.label, { flex: 1 }]}>{title}</Text>
        {value != null && (
          <Text style={[s.label, { fontWeight: "800", fontVariant: ["tabular-nums"] }]}>{money(value)}</Text>
        )}
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={17} color={brand.muted} />
      </Tap>
      {open && children}
    </View>
  );
}
function Overview({ data: d, admin }: { data: Summary; admin?: Session }) {
  const { loans: l, activities: a, sources: b, audit } = d;
  const [month, choose] = useState("");
  const max = Math.max(...d.months.map((m) => m.amount));
  const selected = d.months.find((m) => m.period === month);
  return (
    <>
      <Hero>
        <Eyebrow light>Entradas registradas · {d.year}</Eyebrow>
        <BigMoney value={d.inflows} light size={38} />
        {max > 0 ? (
          <>
            <View style={{ flexDirection: "row", gap: 4 }}>
              {d.months.map((m) => (
                <Tap
                  key={m.period}
                  accessibilityRole="button"
                  accessibilityLabel={periodName(m.period) + " " + money(m.amount)}
                  onPress={() => choose(m.period)}
                  style={{ flex: 1, height: 82, justifyContent: "flex-end", alignItems: "center", gap: 5 }}
                >
                  <View
                    style={{
                      width: "78%",
                      height: Math.max(3, (54 * m.amount) / max),
                      borderRadius: 6,
                      backgroundColor: m.period === month ? brand.gold : "#BDE5C9",
                    }}
                  />
                  <Text style={s.heroText}>{periodName(m.period)[0]?.toUpperCase()}</Text>
                </Tap>
              ))}
            </View>
            <Text style={s.heroText}>
              {selected
                ? periodName(selected.period) + " · " + money(selected.amount)
                : "Toca un mes para ver sus entradas"}
            </Text>
          </>
        ) : (
          <Text style={s.heroText}>Aquí verás la evolución mensual desde el primer ingreso.</Text>
        )}
      </Hero>
      <Card>
        <Eyebrow>Movimiento del grupo</Eyebrow>
        <Detail title="Origen de las entradas">
          <Lines
            values={{
              Comprobantes: b.vouchers,
              "Ventas externas": b.sales,
              "Otros ingresos": b.movements,
              "Reintegros de egresos": b.repayments,
            }}
          />
          <Text style={s.small}>
            Incluye devoluciones y pagos de gestión. El mismo capital puede prestarse varias veces.
          </Text>
          <Detail title="Ver todos los meses">
            <Lines values={Object.fromEntries(d.months.map((m) => [periodName(m.period), m.amount]))} />
          </Detail>
        </Detail>
        <Detail title="Capital prestado" value={l.lent}>
          <Lines
            values={{
              Préstamos: String(l.count),
              "Capital recuperado": l.returned,
              "Capital por cobrar": l.pending,
            }}
          />
        </Detail>
        <Detail title="Intereses cobrados" value={l.interest}>
          <Lines values={{ "Intereses por cobrar": l.expected }} />
          <Text style={s.small}>
            De préstamos, sin multas. Los cobros pueden incluir traspasos internos. No los sumes a las entradas.
          </Text>
        </Detail>
        <Detail title="Utilidad de actividades" value={a.gain}>
          <Lines
            values={{
              Actividades: String(a.count),
              Invertido: a.invested,
              Recuperado: a.recovered,
              "Por recuperar": a.exposed,
              "Sin recuperar al archivar": a.loss,
            }}
          />
          <Text style={s.small}>Primero se recupera el costo de cada actividad.</Text>
        </Detail>
        <Text style={s.small}>Consulta del {new Date(d.asOf).toLocaleString("es-EC")}</Text>
      </Card>
      {!d.books ? (
        <Text style={s.text}>Este ciclo no registra la participación por operación.</Text>
      ) : d.missing > 0 ? (
        <Text style={s.fine}>
          Financiación incompleta en {d.missing} operaciones. El detalle por socio puede ser parcial.
        </Text>
      ) : null}
      {audit && admin && <Audit data={audit} ventures={d.ventures} session={admin} />}
    </>
  );
}
const names: Record<string, string> = {
  fee: "Cuotas",
  agasajo: "Agasajo",
  extra: "Ahorro extra",
  soma: "Fondo SOMA",
};
function Sources({ v }: { v: Venture }) {
  return (
    <>
      <Text style={s.small}>
        {v.date?.slice(0, 10)} · Operación de {money(v.principal)}
      </Text>
      <Lines
        values={Object.fromEntries(
          Object.entries(v.byBucket)
            .filter(([, n]) => n > 0)
            .map(([k, n]) => [names[k], n]),
        )}
      />
    </>
  );
}
function Participation({ data }: { data: Books }) {
  const [filter, pick] = useState("");
  const [limit, show] = useState(6);
  if (!data.enabled)
    return (
      <Empty
        title="Sin desglose individual"
        text="Este grupo no registra qué aportes financiaron cada operación."
      />
    );
  const bucket = data.buckets[filter];
  const options = Object.keys(data.buckets).filter((key) => data.buckets[key].funded > 0);
  const ventures = data.ventures.filter((v) => !filter || v.positions[filter]);
  return (
    <>
      {data.ventures.length > 0 && (
        <>
          <Hero>
            <Eyebrow light>{filter ? names[filter] : "Mi capital"} · En uso</Eyebrow>
            <BigMoney light value={bucket?.lent ?? data.inUse} size={36} />
            <Text style={s.heroText}>{money(bucket?.earned ?? data.earned)} de rendimiento atribuido</Text>
          </Hero>
          <Chips
            selected={filter}
            items={[{ key: "", label: "Todo" }, ...options.map((key) => ({ key, label: names[key] }))]}
            onPick={(key) => {
              pick(key);
              show(6);
            }}
          />
        </>
      )}
      <Card>
        <Eyebrow>{filter ? "Aporte seleccionado" : "Mis aportes"}</Eyebrow>
        {Object.entries(data.buckets)
          .filter(([key]) => !filter || filter === key)
          .map(([key, b]) => (
            <Detail key={key} title={names[key]} value={b.contributed}>
              <Lines
                values={{
                  "En uso": b.lent,
                  "Libre en la bolsa": b.free,
                  "Financiado acumulado": b.funded,
                  "Capital recuperado": b.capitalReturned,
                  "Rendimiento atribuido": b.earned,
                }}
              />
            </Detail>
          ))}
      </Card>
      <Card>
        <Eyebrow>Operaciones que financié · {ventures.length}</Eyebrow>
        {!ventures.length && (
          <Text style={s.text}>
            Cuando tus aportes financien un préstamo o una actividad, podrás seguir aquí su recuperación.
          </Text>
        )}
        {ventures.slice(0, limit).map((v, i) => {
          const part = filter ? v.positions[filter] : v;
          const title = v.kind === "loan" ? "Préstamo" : v.title;
          return (
            <View key={[filter, v.date, v.title, i].join("/")} style={{ gap: 6 }}>
              {i > 0 && <View style={s.divider} />}
              <Detail title={title + (v.date ? " · " + shortDay(v.date.slice(0, 10)) : "")} value={part.myFunded}>
                <Lines
                  values={{
                    "Importe de la operación": v.principal,
                    "Mi participación": part.myPercent + "%",
                    "Capital recuperado": part.myCapitalReturned,
                    "Por recuperar": part.outstanding,
                    "Rendimiento atribuido": part.myEarned,
                  }}
                />
                {!filter && (
                  <>
                    <Text style={s.label}>Origen de mi aporte</Text>
                    <Lines
                      values={Object.fromEntries(Object.entries(v.byBucket).map(([k, n]) => [names[k], n]))}
                    />
                  </>
                )}
              </Detail>
              <Bar pct={part.recoveredPercent} track={brand.paper} color={brand.forest} height={6} />
              <Text style={s.small}>
                {part.recovered
                  ? "Capital recuperado"
                  : money(part.myCapitalReturned) + " recuperados de " + money(part.myFunded)}
              </Text>
            </View>
          );
        })}
        {limit < ventures.length && <GhostButton label="Ver más operaciones" onPress={() => show((n) => n + 6)} />}
        {!!ventures.length && <Text style={s.small}>El reparto definitivo se aprueba al cierre.</Text>}
      </Card>
    </>
  );
}
function Audit({
  data,
  ventures,
  session,
}: {
  data: NonNullable<Summary["audit"]>;
  ventures: Summary["ventures"];
  session: Session;
}) {
  const c = data.cash;
  return (
    <>
      <Card>
        <Eyebrow>Conciliación de caja</Eyebrow>
        <BigMoney value={data.physical} size={32} />
        <Text style={s.text}>Saldo físico según los comprobantes y las salidas registradas.</Text>
        <Lines
          values={{
            "Sin asignar (neto)": data.unallocated,
            "Gestión cobrada": data.management,
            "Gestión entregada": data.payouts,
          }}
        />
        <Eyebrow>Base de capital sin gestión</Eyebrow>
        <BigMoney value={c.cash} size={28} />
        <Lines
          values={{
            "Recaudado computable": c.totalCollected,
            "− Préstamos": c.totalLent,
            "− Actividades": c.totalInvested,
            "Movimientos netos": c.movementsNet,
            "− Entregas de cierre": c.closeoutPayouts,
            "− Retiros": c.withdrawalsDelivered,
            "+ Ventas": c.externalSales,
            "− Gestión adelantada": c.adminFeeAdvances,
            "− Multas SOMA": c.somaFines,
          }}
        />
        {c.cash < 0 && (
          <Text style={s.fine}>
            Base negativa. Revisa la gestión y las asignaciones antes de interpretar la diferencia.
          </Text>
        )}
        <Lines values={{ "Desembolsado menos capital emitido": data.capitalDifference }} />
        <Text style={s.small}>Una diferencia de emisión no implica deuda pendiente.</Text>
      </Card>
      {!!ventures?.length && (
        <Card>
          <Eyebrow>Origen del capital</Eyebrow>
          {ventures.map((v) => (
            <Detail key={v.id} title={v.title} value={v.principal}>
              <Sources v={v} />
              <Lines values={{ Recuperado: v.capitalReturned, Rendimiento: v.earned }} />
              <Detail title="Ver financiadores">
                <Read<Share[]>
                  session={session}
                  path={"manage/fundings/" + (v.kind === "loan" ? "loans" : "activities") + "/" + v.id}
                >
                  {(shares) =>
                    shares.map((r, i) => (
                      <View key={i} style={{ gap: 6 }}>
                        <Text style={s.label}>
                          {r.name} · {r.bucketLabel}
                        </Text>
                        <Lines
                          values={{
                            ["Aporte · " + r.percent + "%"]: r.funded,
                            Recuperado: r.capitalReturned,
                            Rendimiento: r.earned,
                          }}
                        />
                      </View>
                    ))
                  }
                </Read>
              </Detail>
            </Detail>
          ))}
        </Card>
      )}
    </>
  );
}
export function AdminResults({ slug, session }: { slug: string; session: Session }) {
  const [open, set] = useState(false);
  return (
    <>
      <GhostButton label="Resultados y conciliación" onPress={() => set(true)} />
      <Sheet visible={open} title="Resultados del ciclo" onClose={() => set(false)}>
        {open && (
          <Read<Summary> key={slug} session={session} path={"manage/results/" + slug}>
            {(d) => <Overview data={d} admin={session} />}
          </Read>
        )}
      </Sheet>
    </>
  );
}
function Projection({ d, slug }: { d: Forecast; slug: string }) {
  if (!d.available)
    return (
      <Empty title="Sin proyección disponible" text="Todavía no hay una estimación del cierre para tu cuenta." />
    );
  return (
    <>
      <Hero>
        <Eyebrow light>Interés atribuido estimado</Eyebrow>
        <BigMoney light value={d.attributed} />
        <Text style={s.heroText}>
          {d.basis === "cycle"
            ? "Con el ritmo de préstamos de este ciclo."
            : d.basis === "previous_cycle"
              ? "Con el ritmo del ciclo anterior."
              : "Sin historial suficiente para estimar nuevos préstamos."}{" "}
          El reparto puede cambiar.
        </Text>
      </Hero>
      <Card>
        <Eyebrow>Mi meta de intereses · {d.thresholdPercent}%</Eyebrow>
        <Lines
          values={{
            "Meta estimada": d.goal,
            "Ya pagué": d.ownPaid,
            "Tengo por pagar": d.ownPending,
            "Faltaría cubrir": d.gap,
          }}
        />
        {d.payoutIfReach != null && d.payoutIfNot != null && (
          <>
            <Text style={s.label}>Reparto estimado de intereses</Text>
            <Lines values={{ "Si alcanzo la meta": d.payoutIfReach, "Si quedo por debajo": d.payoutIfNot }} />
            <Text style={s.small}>Escenarios del cierre. No descuentan el costo de solicitar otro préstamo.</Text>
          </>
        )}
      </Card>
      {!!d.options.length && (
        <Card>
          <Eyebrow>Propuesta de préstamo</Eyebrow>
          <Text style={s.text}>Consulta el costo y los plazos antes de decidir.</Text>
          <GhostButton
            label="Ver opciones en Préstamo"
            onPress={() => router.navigate(`/socio/${slug}/prestamo`)}
          />
        </Card>
      )}
    </>
  );
}
function LoanOption({ option: o, checking, onPress }: { option: Option; checking: boolean; onPress: () => void }) {
  return (
    <View style={{ gap: 10, padding: 14, borderRadius: 18, backgroundColor: brand.paper }}>
      <Text style={s.title}>
        {money(o.amount)} · {o.termMonths} {o.termMonths === 1 ? "mes" : "meses"}
      </Text>
      <Lines values={{ "Cuota estimada": o.monthly, "Costo en intereses": o.interest }} />
      <View style={s.divider} />
      <Lines values={{ "Total a devolver": o.total }} />
      <GhostButton label="Usar en el simulador" disabled={checking} onPress={onPress} />
    </View>
  );
}
export function SuggestedLoans({
  id,
  session,
  choose,
}: {
  id: string;
  session: Session;
  choose: (o: Option & { expiresAt: string }) => void;
}) {
  const [checking, check] = useState(false);
  const [message, notify] = useState("");
  async function verify(option: Option, expiresAt?: string) {
    check(true);
    notify("");
    try {
      const current = await api<Forecast>("member/projection/" + id, session);
      const offer = current.options?.find(
        (o) =>
          o.amount === option.amount &&
          o.termMonths === option.termMonths &&
          o.interest === option.interest &&
          o.monthly === option.monthly,
      );
      if (offer && expiresAt && current.expiresAt === expiresAt) choose({ ...offer, expiresAt });
      else notify("La propuesta cambió o venció. Vuelve a consultar las propuestas.");
    } catch {
      notify("No se pudo verificar la propuesta. Inténtalo de nuevo.");
    } finally {
      check(false);
    }
  }
  return (
    <Read<Forecast> session={session} path={"member/projection/" + id}>
      {(d) =>
        d.options?.length ? (
          <>
            <Eyebrow>Opciones propuestas</Eyebrow>
            {!!message && <Text style={s.fine}>{message}</Text>}
            {d.expiresAt && (
              <Text style={s.text}>Válida hasta {new Date(d.expiresAt).toLocaleString("es-EC")}</Text>
            )}
            {d.options.map((o, i) => (
              <LoanOption key={i} option={o} checking={checking} onPress={() => void verify(o, d.expiresAt)} />
            ))}
          </>
        ) : (
          <Text style={s.text}>No tienes una propuesta vigente.</Text>
        )
      }
    </Read>
  );
}
export function GroupResults({ data, page, refresh }: { data: MemberGroupView; page: string; refresh: number }) {
  const { session } = useSession();
  if (!session) return null;
  const { group: g, closeout: c } = data;
  const path = "member/" + page + "/" + g.id;
  const key = [session.user.id, g.id, g.cycleYear, page].join("-");
  if (page === "projection" && c)
    return (
      <Card>
        <Eyebrow>Cierre aprobado · {c.year}</Eyebrow>
        <BigMoney value={c.entitlement} />
        <Lines values={{ Entregado: c.paid, Pendiente: c.remaining }} />
        {c.interestLines.map((line, i) => (
          <Text key={i} style={s.text}>
            {line}
          </Text>
        ))}
      </Card>
    );
  const props = { path, session, refresh };
  if (page === "projection")
    return (
      <Read<Forecast> key={key} {...props}>
        {(d) => <Projection d={d} slug={g.slug} />}
      </Read>
    );
  if (page === "participation")
    return (
      <Read<Books> key={key} {...props}>
        {(d) => <Participation data={d} />}
      </Read>
    );
  return (
    <Read<Summary> key={key} {...props} cache={key}>
      {(d) => <Overview data={d} />}
    </Read>
  );
}
