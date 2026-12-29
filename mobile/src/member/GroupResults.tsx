import { CloseoutReceipt } from "./CloseoutReceipt";
import { LoanFundingDetail } from "../manage/LoanFundingDetail";
import { GroupSections, SectionActive } from "./GroupSections";
import { groupPages } from "./groupPages";
import { MoneyHistory } from "./MoneyHistory";
import type { MemberHistory } from "./moneyTimeline";
import React, { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { useSession } from "../sessionContext";
import { loadWithCopy, peekCopy } from "../offline/store";
import { sessionEndMessage } from "./useMemberGroup";
import { OfflineBanner } from "./parts";
import { Bar, Card, Hero, BigMoney, Eyebrow, s, Empty } from "./ui";
import { cashChecks, fundingSummary } from "./adminFinance";
import { Segmented, Chips, GhostButton, Sheet } from "./finance/kit";
import { money, shortDay, periodName } from "./format";
import type { MemberGroupView } from "./types";

type Amounts = Record<string, number>;
type Venture = { title: string; date: string | null; byBucket: Amounts; principal: number };
export type Summary = {
  inUse?: number;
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
  ventures?: (Venture & { archived?: boolean; kind: string; id: string; earned: number; capitalReturned: number })[];
};
type Position = {
  myFunded: number;
  myPercent?: number;
  myCapitalReturned: number;
  myEarned: number;
  outstanding: number;
  recoveredPercent: number;
  recovered: boolean;
};
export type Books = {
  enabled: boolean;
  inUse: number;
  earned: number;
  buckets: Record<string, Amounts>;
  ventures: (Omit<Venture, "principal"> & { principal?: number } & Position & { kind: string; positions: Record<string, Position> })[];
};
export type Share = {
  name: string;
  bucketLabel: string;
  funded: number;
  percent: number;
  capitalReturned: number;
  earned: number;
};
type Option = { amount: number; termMonths: number; monthly: number; total: number; interest: number };
type ClosingView =
  | { available: false }
  | {
      available: true;
      fee: number;
      agasajo: number;
      extra: number;
      interest: number;
      total: number;
      pending: number;
      refund: boolean;
      basis: string;
      thresholdPercent: number;
      attributed: number;
      goal: number;
      gap: number;
      ownPaid: number;
      ownPending: number;
    };
type Forecast = {
  options: Option[];
  expiresAt?: string;
};

function initialCopy<T>(session: Session, key: string) {
  const copy = peekCopy<T>(session.user.id, key);
  return copy ? { data: copy.data, savedAt: null } : undefined;
}

function initialPage<T>(
  pages: ReturnType<typeof groupPages> | undefined,
  path: string,
  session: Session,
  refresh: number,
) {
  const page = pages?.peek<T>(path, session, refresh);
  return page ? { data: page.data, savedAt: null } : undefined;
}

function Read<T>({
  session,
  path,
  cache,
  pages,
  refresh = 0,
  children,
}: {
  session: Session;
  path: string;
  cache?: string;
  pages?: ReturnType<typeof groupPages>;
  refresh?: number;
  children: (data: T) => React.ReactNode;
}) {
  const { signOut } = useSession();
  const active = React.useContext(SectionActive);
  const [result, setResult] = useState<{ data: T; savedAt: number | null } | undefined>(() =>
    cache ? initialCopy<T>(session, cache) : initialPage<T>(pages, path, session, refresh),
  );
  const [failed, fail] = useState(false);
  const [retry, again] = useState(0);
  const previous = React.useRef({ refresh: 0, retry: 0 });
  useFocusEffect(
    useCallback(() => {
      if (!active) return;
      let current = true;
      fail(false);
      const force = previous.current.refresh !== refresh || previous.current.retry !== retry;
      previous.current = { refresh, retry };
      const warm = initialPage<T>(pages, path, session, refresh);
      if (warm && !force) {
        setResult((current) => (current?.data === warm.data ? current : warm));
        return;
      }
      // Al revalidar una sección visible, conserva sus filtros mientras llega el nuevo dato.
      if ((!cache && !pages) || session.offline || (force && retry > 0)) setResult(undefined);
      const task = cache
        ? loadWithCopy<T>(
            path,
            session,
            cache,
            (c) => {
              if (current && !force) setResult({ data: c.data, savedAt: null });
            },
            !force,
          )
        : (pages
            ? pages.read(path, session, refresh, () => api<T>(path, session))
            : api<T>(path, session)
          ).then((data) => ({ data, savedAt: null }));
      void task
        .then((value) => {
          if (current)
            setResult((prev) =>
              prev && prev.data === value.data && prev.savedAt === value.savedAt ? prev : value,
            );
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
    }, [active, session, path, cache, pages, refresh, retry, signOut]),
  );
  const content = React.useMemo(() => result && children(result.data), [children, result]);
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
      {content}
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
type PersonalLinks = { saved: number; onPage: (page: string) => void };
export function Overview({ data: d, personal }: { data: Summary; personal?: PersonalLinks }) {
  const { loans: l, activities: a, sources: b } = d;
  const [month, choose] = useState("");
  const [metric, select] = useState("");
  const max = Math.max(0, ...d.months.map((m) => m.amount));
  const selected = d.months.find((m) => m.period === month);
  const items = [
    { key: "interest", icon: "trending-up-outline", label: "Intereses cobrados", value: l.interest },
    { key: "gain", icon: "storefront-outline", label: "Utilidad de actividades", value: a.gain },
  ] as const;
  return (
    <>
      <Hero style={{ gap: 10 }}>
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <Eyebrow light>Entradas del ciclo</Eyebrow>
          </View>
          <Text style={s.heroText}>{d.year}</Text>
        </View>
        <BigMoney value={d.inflows} light size={38} />
        {max > 0 ? (
          <>
            <View style={{ flexDirection: "row", gap: 2 }}>
              {d.months.map((m) => {
                const active = m.period === month;
                return (
                  <Tap
                    key={m.period}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={periodName(m.period) + " · " + money(m.amount)}
                    onPress={() => choose(active ? "" : m.period)}
                    style={{ flex: 1, height: 76, justifyContent: "flex-end", alignItems: "center", gap: 6 }}
                  >
                    <View
                      style={{
                        width: "68%",
                        height: Math.max(3, (50 * m.amount) / max),
                        borderRadius: 5,
                        backgroundColor: active ? brand.goldSoft : m.amount > 0 ? "#BDE5C9" : "#FFFFFF40",
                      }}
                    />
                    <Text
                      style={{ fontSize: 12, fontWeight: "700", color: active ? brand.goldSoft : "white" }}
                    >
                      {periodName(m.period)[0]?.toUpperCase()}
                    </Text>
                  </Tap>
                );
              })}
            </View>
            <View style={[s.row, { minHeight: 24 }]}>
              <Ionicons
                name={selected ? "calendar-outline" : "hand-left-outline"}
                size={16}
                color={brand.goldSoft}
              />
              <Text accessibilityLiveRegion="polite" style={[s.heroText, { flex: 1 }]}>
                {selected ? periodName(selected.period) : "Toca un mes para ver sus entradas"}
              </Text>
              {selected && <Text style={[s.label, { color: "white" }]}>{money(selected.amount)}</Text>}
            </View>
          </>
        ) : (
          <Text style={s.heroText}>El gráfico mensual aparecerá con el primer ingreso.</Text>
        )}
      </Hero>
      <View style={{ flexDirection: "row", gap: 10 }}>
        {items.map((item) => {
          const active = metric === item.key;
          return (
            <Tap
              key={item.key}
              accessibilityRole="button"
              accessibilityState={{ expanded: active }}
              onPress={() => select(active ? "" : item.key)}
              style={[
                s.card,
                {
                  flex: 1,
                  padding: 14,
                  borderRadius: 20,
                  gap: 7,
                  backgroundColor: active ? brand.goldWash : "white",
                },
              ]}
            >
              <View style={[s.row, { justifyContent: "space-between" }]}>
                <Ionicons name={item.icon} size={21} color={brand.forest} />
                <Ionicons name={active ? "chevron-up" : "chevron-down"} size={16} color={brand.muted} />
              </View>
              <Text style={[s.small, { fontWeight: "600", flexGrow: 1 }]}>{item.label}</Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[s.title, { fontSize: 20, fontVariant: ["tabular-nums"] }]}
              >
                {money(item.value)}
              </Text>
            </Tap>
          );
        })}
      </View>
      {metric === "interest" && (
        <Card>
          <Eyebrow>Intereses de préstamos</Eyebrow>
          <Lines values={{ Cobrados: l.interest, "Por cobrar": l.expected }} />
          <Text style={s.text}>
            Excluyen multas. Los cobros pueden incluir traspasos internos. No los sumes a las entradas.
          </Text>
        </Card>
      )}
      {metric === "gain" && (
        <Card>
          <Eyebrow>Actividades · {a.count}</Eyebrow>
          <Lines
            values={{
              Invertido: a.invested,
              Recuperado: a.recovered,
              "Por recuperar": a.exposed,
              "Sin recuperar al archivar": a.loss,
              Utilidad: a.gain,
            }}
          />
          <Text style={s.text}>
            Cada actividad recupera primero su costo. Solo el excedente genera utilidad.
          </Text>
        </Card>
      )}
      <Card>
        <Eyebrow>Capital en uso</Eyebrow>
        {d.inUse != null && <BigMoney value={d.inUse} size={32} />}
        {d.inUse != null && d.inUse > 0 && (
          <Bar pct={(100 * l.pending) / d.inUse} color={brand.forest} track={brand.gold} height={9} />
        )}
        {(
          [
            ["Préstamos", l.pending, brand.forest],
            ["Actividades abiertas", a.exposed, brand.gold],
          ] as const
        ).map(([label, value, color]) => (
          <View key={label} style={s.row}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
            <Text style={[s.text, { flex: 1 }]}>{label}</Text>
            <Text style={s.label}>{money(value)}</Text>
          </View>
        ))}
        <View style={s.divider} />
        <Detail title="Total prestado" value={l.lent}>
          <Lines
            values={{
              Préstamos: String(l.count),
              "Capital recuperado": l.returned,
              "Capital por cobrar": l.pending,
            }}
          />
          <Text style={s.small}>El capital recuperado puede volver a prestarse durante el ciclo.</Text>
        </Detail>
      </Card>
      {personal && (
        <Card style={{ backgroundColor: brand.goldWash }}>
          <Eyebrow>Mi ahorro · Cuotas y agasajo</Eyebrow>
          <BigMoney value={personal.saved} size={30} />
          <View style={s.row}>
            {["participation", "projection"].map((key) => (
              <Tap
                key={key}
                accessibilityRole="button"
                onPress={() => personal.onPage(key)}
                style={[
                  s.row,
                  {
                    flex: 1,
                    minHeight: 46,
                    backgroundColor: "white",
                    borderRadius: 14,
                    paddingHorizontal: 10,
                    gap: 3,
                  },
                ]}
              >
                <Text style={{ flex: 1, fontWeight: "700", color: brand.forest }}>
                  {key === "participation" ? "Mi dinero" : "Mi cierre"}
                </Text>
                <Ionicons name="arrow-forward" color={brand.forest} size={15} />
              </Tap>
            ))}
          </View>
        </Card>
      )}
      <Card>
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
            Incluye devoluciones y pagos de gestión. Las entradas acumuladas no indican cuánto queda en caja.
          </Text>
        </Detail>
        <View style={s.divider} />
        <Detail title="Entradas por mes">
          <Lines values={Object.fromEntries(d.months.map((m) => [periodName(m.period), m.amount]))} />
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
export function Participation({ data, history, saved }: { data: Books; history: React.ReactNode; saved?: number }) {
  const [open, setOpen] = useState(false);
  const aggregate = saved !== undefined && <Card>
    <Eyebrow>Mi ahorro · Cuotas y agasajo</Eyebrow>
    <BigMoney value={saved} size={30} />
  </Card>;
  const link = (
    <>
      <GhostButton label="Ver todos mis movimientos" onPress={() => setOpen(true)} />
      {open && (
        <Sheet
          visible
          title="Mis movimientos"
          subtitle={
            data.enabled
              ? "Cada bolsa reúne tus aportes sin multas. Las recuperaciones muestran tu parte de lo cobrado por el grupo."
              : "Tus aportes se muestran sin multas."
          }
          onClose={() => setOpen(false)}
        >
          {history}
        </Sheet>
      )}
    </>
  );
  const [filter, pick] = useState("");
  const [limit, show] = useState(6);
  if (!data.enabled)
    return (
      <>
        {aggregate}
        {link}
        <Empty
          title="Sin registro histórico"
          text="Este grupo no registra qué aportes financiaron cada operación."
        />
      </>
    );
  const bucket = data.buckets[filter];
  const options = Object.keys(data.buckets).filter((key) => data.buckets[key].funded > 0);
  const ventures = data.ventures.filter((v) => !filter || v.positions[filter]);
  return (
    <>
      {aggregate}
      {data.ventures.length > 0 && (
        <>
          <Hero>
            <Eyebrow light>Capital comprometido</Eyebrow>
            <BigMoney light value={data.inUse} size={36} />
            <Text style={s.heroText}>{money(data.earned)} de rendimiento atribuido en total</Text>
            {bucket && <Text style={s.heroText}>{names[filter]} · {money(bucket.lent)} comprometidos · {money(bucket.earned)} de rendimiento</Text>}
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
      {link}
      <Card>
        <Eyebrow>{filter ? "Aporte seleccionado" : "Mis aportes"}</Eyebrow>
        {Object.entries(data.buckets)
          .filter(([key]) => !filter || filter === key)
          .map(([key, b]) => (
            <Detail key={key} title={names[key]} value={b.contributed}>
              <Lines
                values={{
                  Aportado: b.contributed,
                  Comprometido: b.lent,
                  "Capital recuperado": b.capitalReturned,
                  "Rendimiento atribuido": b.earned,
                  "Libre en la bolsa": b.free,
                  "Financiado acumulado": b.funded,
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
              <Detail
                title={title + (v.date ? " · " + shortDay(v.date.slice(0, 10)) : "")}
                value={part.myFunded}
              >
                <Lines
                  values={{
                    Aportado: part.myFunded,
                    Comprometido: part.outstanding,
                    "Capital recuperado": part.myCapitalReturned,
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
        {limit < ventures.length && (
          <GhostButton label="Ver más operaciones" onPress={() => show((n) => n + 6)} />
        )}
        {!!ventures.length && <Text style={s.small}>El reparto definitivo se aprueba al cierre.</Text>}
      </Card>
    </>
  );
}
function CashReport({ data, vouchers }: { data: NonNullable<Summary["audit"]>; vouchers: number }) {
  const c = data.cash;
  const { adjustments, residual, alerts } = cashChecks(data, vouchers);
  return (
    <>
      <Hero>
        <Eyebrow light>Deberías tener en caja</Eyebrow>
        <BigMoney light value={data.physical} size={36} />
        <Text style={s.heroText}>Compara este total con el efectivo y las cuentas del grupo. Incluye los anticipos recibidos.</Text>
        <View style={{ height: 1, backgroundColor: "#FFFFFF40", marginVertical: 6 }} />
        <View style={s.row}>
          <Text style={[s.heroText, { flex: 1 }]}>Capital sin gestión</Text>
          <Text style={[s.label, { color: "white", fontVariant: ["tabular-nums"] }]}>{money(c.cash)}</Text>
        </View>
      </Hero>
      <Card>
        <View style={s.row}>
          <Ionicons name={alerts.length ? "alert-circle-outline" : "checkmark-circle-outline"} size={23}
            color={alerts.length ? "#945715" : brand.forest} />
          <Text style={[s.label, { flex: 1 }]}>{alerts.length ? "Por revisar" : "Registros sin descuadres"}</Text>
        </View>
        {alerts.map(alert => <Text key={alert} style={s.text}>{alert}</Text>)}
        {!!residual && <Text style={s.fine}>Diferencia pendiente {money(residual)}</Text>}
        <Lines values={{
          "Pagos recibidos": vouchers,
          "Sin asignar (neto)": data.unallocated,
          "Gestión cobrada": data.management,
          "Gestión entregada": data.payouts,
        }} />
        <Text style={s.small}>La gestión se separa del capital aunque todavía esté en caja.</Text>
      </Card>
      <Card>
        <Eyebrow>Comprobar las cifras</Eyebrow>
        <Detail title="De caja a capital">
          <Lines values={{
            "Caja registrada": data.physical,
            ...Object.fromEntries(Object.entries(adjustments).filter(([, v]) => v !== 0)),
            "Capital sin gestión": c.cash,
          }} />
          <Text style={s.small}>La gestión entregada ya salió de caja. Se suma aquí para evitar descontarla dos veces.</Text>
        </Detail>
        <Detail title="Cálculo del capital sin gestión">
          <Lines
            values={{
              "Recaudado computable": c.totalCollected,
              Ventas: c.externalSales,
              "Movimientos netos": c.movementsNet,
              Préstamos: -c.totalLent,
              Actividades: -c.totalInvested,
              "Entregas de cierre": -c.closeoutPayouts,
              Retiros: -c.withdrawalsDelivered,
              "Gestión adelantada": -c.adminFeeAdvances,
              "Multas SOMA": -c.somaFines,
              "Capital sin gestión": c.cash,
            }}
          />
        </Detail>
        <Detail title="Entradas y salidas de caja">
          <Lines
            values={{
              Comprobantes: vouchers,
              Ventas: c.externalSales,
              "Movimientos netos": c.movementsNet,
              Préstamos: -c.totalLent,
              Actividades: -c.totalInvested,
              "Gestión entregada": -data.payouts,
              "Entregas de cierre": -c.closeoutPayouts,
              Retiros: -c.withdrawalsDelivered,
              "Multas SOMA": -c.somaFines,
              "Caja registrada": data.physical,
            }}
          />
        </Detail>
        <Detail title="Control de préstamos" value={data.capitalDifference}>
          <Text style={s.text}>
            Desembolsado menos capital emitido en cuotas. Una diferencia de emisión no implica deuda
            pendiente.
          </Text>
        </Detail>
      </Card>
    </>
  );
}

function Shares({ rows }: { rows: Share[] }) {
  if (!rows.length) return <Text style={s.small}>Sin participaciones registradas.</Text>;
  return (
    <>
      {rows.map((r, i) => (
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
      ))}
    </>
  );
}

type ReportProps = { data: Summary } & (
  { session: Session; slug: string; example?: never } | { session?: never; slug?: never; example: Record<string, Share[]> }
);
function Financing({ data, session, slug, example }: ReportProps) {
  const { signOut } = useSession();
  const onSessionEnd = useCallback(() => void signOut("Vuelve a ingresar."), [signOut]);
  const [kind, pick] = useState("");
  const [limit, show] = useState(6);
  const rows = (data.ventures ?? []).filter((v) => !kind || kind === v.kind);
  const { total, gaps, sources } = fundingSummary(rows);
  if (!data.books)
    return (
      <Empty
        title="Sin financiación individual"
        text="Este grupo no registró el origen del capital por operación."
      />
    );
  return (
    <>
      <Chips
        items={[
          { key: "", label: "Todo" },
          { key: "loan", label: "Préstamos" },
          { key: "activity", label: "Actividades" },
        ]}
        selected={kind}
        onPick={(k) => {
          pick(k);
          show(6);
        }}
      />
      {!!(data.missing || gaps) && (
        <Text style={s.fine}>Cobertura parcial. Hay operaciones del grupo sin financiación completa.</Text>
      )}
      {!rows.length ? (
        <Empty title="Sin operaciones" text="No hay financiaciones registradas en esta vista." />
      ) : (
        <>
          <Card>
            <Eyebrow>Financiación acumulada</Eyebrow>
            <BigMoney value={total} size={30} />
            <Lines values={Object.fromEntries(Object.entries(sources).map(([k, n]) => [names[k] ?? k, n]))} />
            <Text style={s.small}>El mismo capital puede financiar varias operaciones al recuperarse.</Text>
          </Card>
          <Card>
            <Eyebrow>Operaciones · {rows.length}</Eyebrow>
            {rows.slice(0, limit).map((v) => (
              <Detail key={v.kind + v.id} title={v.title} value={v.principal}>
                <Sources v={v} />
                <Lines
                  values={{
                    "Capital recuperado": v.capitalReturned,
                    [v.archived ? "Pérdida" : "Por recuperar"]: Math.max(0, Math.round(v.principal * 100) - Math.round(v.capitalReturned * 100)) / 100,
                    [v.kind === "activity" ? "Ganancia" : "Intereses cobrados"]: v.earned,
                  }}
                />
                <Detail title="Ver financiadores">
                  {session ? (
                    <LoanFundingDetail
                      id={v.id}
                      principal={v.principal}
                      context={{ session, slug, onSessionEnd }}
                      expected={{ recovered: v.capitalReturned, gain: v.earned }}
                      activity={v.kind === "activity" ? {
                        archived: v.archived === true, recovered: v.capitalReturned, gain: v.earned,
                      } : undefined}
                    />
                  ) : (
                    <Shares rows={example[v.id] ?? []} />
                  )}
                </Detail>
              </Detail>
            ))}
            {rows.length > limit && (
              <GhostButton label="Ver más operaciones" onPress={() => show(limit + 6)} />
            )}
          </Card>
        </>
      )}
    </>
  );
}
export function AdminReport(props: ReportProps) {
  const [tab, set] = useState("cash");
  const { data } = props;
  return (
    <>
      <Segmented
        value={tab}
        onChange={set}
        options={[
          { value: "cash", label: "Caja" },
          { value: "funding", label: "Fondos" },
          { value: "summary", label: "Resultados" },
        ]}
      />
      {tab === "summary" ? (
        <Overview data={data} />
      ) : tab === "funding" ? (
        <Financing {...props} />
      ) : data.audit ? (
        <CashReport data={data.audit} vouchers={data.sources.vouchers} />
      ) : (
        <Text style={s.text}>Conciliación no disponible.</Text>
      )}
    </>
  );
}
export function AdminResults({ slug, session }: { slug: string; session: Session }) {
  const [open, set] = useState(false);
  const [revision, refresh] = useState(0);
  return (
    <>
      <Tap accessibilityRole="button" accessibilityLabel="Abrir resultados y conciliación del ciclo"
        onPress={() => set(true)} style={[s.row, { backgroundColor: "white", paddingHorizontal: 16, paddingVertical: 12, minHeight: 56, borderBottomWidth: 1, borderColor: brand.line }]}>
        <Ionicons name="bar-chart-outline" size={22} color={brand.forest} />
        <Text style={[s.label, { color: brand.forest, flex: 1 }]}>Resultados y conciliación</Text>
        <Ionicons name="chevron-forward" size={18} color={brand.muted} />
      </Tap>
      <Sheet fullHeight visible={open} title="Resultados y conciliación" onClose={() => set(false)}>
        {open && (
          <Read<Summary> key={slug} session={session} refresh={revision} path={"manage/results/" + slug}>
            {(d) => <>
              <View style={s.row}>
                <Text style={[s.small, { flex: 1 }]}>Ciclo {d.year} · Todo el grupo</Text>
                <Tap accessibilityRole="button" accessibilityLabel="Actualizar resultados" onPress={() => refresh(n => n + 1)}
                  style={[s.row, { minHeight: 44, paddingHorizontal: 8 }]}>
                  <Ionicons name="refresh-outline" size={17} color={brand.forest} />
                  <Text style={[s.small, { color: brand.forest, fontWeight: "700" }]}>Actualizar</Text>
                </Tap>
              </View>
              <AdminReport data={d} session={session} slug={slug} />
            </>}
          </Read>
        )}
      </Sheet>
    </>
  );
}
export function Closing({
  d,
  year,
  savings,
}: {
  d: ClosingView;
  year: number;
  savings: Pick<MemberGroupView["savings"], "saved" | "target" | "pct">;
}) {
  const progress = (
    <Card>
      <Eyebrow>Mi ahorro · Cuotas y agasajo</Eyebrow>
      <View style={s.row}>
        <Text style={[s.title, { flex: 1 }]}>{money(savings.saved)}</Text>
        {savings.target > 0 && <Text style={s.text}>de {money(savings.target)}</Text>}
      </View>
      {savings.target > 0 && <Bar pct={savings.pct} track={brand.line} color={brand.forest} />}
    </Card>
  );
  if (!d.available)
    return (
      <>
        {progress}
        <Empty
          title="Aún no hay una estimación"
          text="Cuando se apruebe el cierre verás aquí el valor de tu entrega."
        />
      </>
    );
  const components = [
    { label: "Cuotas", amount: d.fee, color: brand.forest },
    { label: "Agasajo", amount: d.agasajo, color: brand.gold },
    { label: "Ahorro extra con rendimiento", amount: d.extra, color: "#366D95" },
    { label: "Reparto de intereses", amount: d.interest, color: "#835CA4" },
  ].filter((item) => item.amount > 0);
  return (
    <>
      <Hero>
        <Eyebrow light>Diciembre de {year}</Eyebrow>
        <Text style={s.heroText}>Podrías recibir</Text>
        <BigMoney value={d.total} light size={40} />
        <Text style={s.heroText}>
          {d.pending > 0
            ? "Incluye " + money(d.pending) + " en aportes que todavía faltan por pagar."
            : "Estimación sujeta al cierre del grupo."}
        </Text>
      </Hero>
      {components.length > 0 && (
        <Card>
          <Eyebrow>De dónde sale el total</Eyebrow>
          <View style={{ flexDirection: "row", height: 12, borderRadius: 6, overflow: "hidden", gap: 2 }}>
            {components.map((c) => (
              <View key={c.label} style={{ flex: c.amount, backgroundColor: c.color }} />
            ))}
          </View>
          {components.map((c) => (
            <View key={c.label} style={s.row}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.color }} />
              <Text style={[s.text, { flex: 1 }]}>{c.label}</Text>
              <Text style={s.label}>{money(c.amount)}</Text>
            </View>
          ))}
          {!d.refund && <Text style={s.small}>Esta estimación no incluye la devolución del agasajo.</Text>}
        </Card>
      )}
      <View style={{ paddingHorizontal: 16, paddingVertical: 8, gap: 8 }}>
        <Text style={s.label}>
          {d.attributed <= 0
            ? "Todavía no hay intereses estimados"
            : d.gap > 0
              ? "Cómo influyen tus pagos"
              : d.ownPaid >= d.goal
                ? "Ya alcanzaste la meta estimada"
                : "Vas por buen camino"}
        </Text>
        <Text style={s.text}>
          {d.attributed <= 0
            ? "La estimación puede cambiar cuando el grupo cobre intereses."
            : d.gap > 0
              ? "Con los pagos previstos, recibirías " +
                money(d.interest) +
                " de intereses. La diferencia para alcanzar la meta no es una deuda."
              : d.ownPaid >= d.goal
                ? "Los intereses que ya pagaste cubren la meta actual del grupo."
                : "Si pagas tus cuotas pendientes, se estima que alcanzarás la meta del grupo."}
        </Text>
        <Detail title="¿Cómo se calcula?">
          {d.attributed > 0 && (
            <>
              <Text style={s.text}>
                Por tus aportes te corresponderían {money(d.attributed)} antes de aplicar las reglas. Para
                recibir la parte completa, el grupo pide que tus préstamos generen al menos el{" "}
                {d.thresholdPercent}% de esa cifra en intereses.
              </Text>
              <Lines
                values={{
                  "Meta estimada": d.goal,
                  "Intereses ya pagados": d.ownPaid,
                  "Intereses pendientes": d.ownPending,
                }}
              />
              {d.gap > 0 && (
                <Text style={s.text}>
                  Si pagas lo pendiente, faltarían {money(d.gap)} para alcanzar la meta.
                </Text>
              )}
            </>
          )}
          <Text style={s.text}>
            Se supone que se pagan las cuotas y préstamos pendientes.{" "}
            {d.basis === "cycle"
              ? "Se usa el ritmo de préstamos del ciclo actual."
              : d.basis === "previous_cycle"
                ? "Se usa el ritmo de préstamos del ciclo anterior."
                : "No se estiman nuevos préstamos."}{" "}
            Las actividades se valoran según lo recuperado hasta hoy. No se incluyen premios futuros. El valor
            final puede cambiar.
          </Text>
        </Detail>
      </View>
      {progress}
    </>
  );
}
function LoanOption({
  option: o,
  checking,
  onPress,
}: {
  option: Option;
  checking: boolean;
  onPress: () => void;
}) {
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
              <LoanOption
                key={i}
                option={o}
                checking={checking}
                onPress={() => void verify(o, d.expiresAt)}
              />
            ))}
          </>
        ) : (
          <Text style={s.text}>No tienes una propuesta vigente.</Text>
        )
      }
    </Read>
  );
}
type ResultsProps = {
  data: MemberGroupView;
  page: string;
  refresh: number;
  onPage: (page: string) => void;
};

export function GroupResults({ page, data, refresh, onPage }: ResultsProps) {
  const { session } = useSession();
  if (!session) return null;
  const key = JSON.stringify([session.user.id, session.sessionId, data.group.id, data.group.cycleYear, data.selectedAccount]);
  const shared = { data, refresh, onPage, session };
  return (
    <GroupSections
      key={key}
      page={page}
      sections={{
        results: <ResultSection page="results" {...shared} />,
        participation: <ResultSection page="participation" {...shared} />,
        projection: <ResultSection page="projection" {...shared} />,
      }}
    />
  );
}

const ResultSection = React.memo(function ResultSection({
  data,
  page,
  refresh,
  onPage,
  session,
}: ResultsProps & { session: Session }) {
  const [pages] = useState(groupPages);
  const { group: g, closeout: c } = data;
  const path = "member/" + (page === "projection" ? "closing" : page) + "/" + g.id;
  const key = [session.user.id, g.id, g.cycleYear, page].join("-");
  const account = data.selectedAccount ? "cuenta=" + encodeURIComponent(data.selectedAccount) : "";
  if (page === "projection" && c) return <CloseoutReceipt closeout={c} />;
  if (account && page === "projection") return <Empty title="Cierre pendiente" text="El recibo aparecerá cuando el grupo apruebe el cierre." />;
  const props = { path, session, refresh };
  if (page === "projection")
    return (
      <Read<ClosingView> pages={pages} key={key} {...props}>
        {(d) => <Closing d={d} year={g.cycleYear} savings={data.savings} />}
      </Read>
    );
  if (page === "participation")
    return (
      <Read<Books> pages={pages} key={key} {...props} path={path + "?view=own" + (account ? "&" + account : "")}>
        {(d) => (
          <Participation
            saved={data.savings.saved}
            data={d}
            history={
              <Read<MemberHistory> session={session} path={"member/history/" + g.id + (account ? "?" + account : "")}>
                {(history) => <MoneyHistory data={history} />}
              </Read>
            }
          />
        )}
      </Read>
    );
  return (
    <Read<Summary> key={key} {...props} cache={key}>
      {(d) => <Overview data={d} personal={{ saved: data.savings.saved, onPage }} />}
    </Read>
  );
});
