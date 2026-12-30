import { useState, useEffect } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { forgetCash } from "../offline/store";
import { BigMoney, Card, Dot, Eyebrow, Hero, Row, Screen, s } from "../member/ui";
import { FormError, GhostButton, Note, PrimaryButton, Segmented, Sheet, TextBox } from "../member/finance/kit";
import { money, shortDay, monthLong } from "../member/format";
import {
  keys,
  matches,
  names,
  total,
  statuses,
  depositWindow,
  type Capital,
  type Bucket,
  type Balance,
  type Person,
  type Venture,
  type Withdrawal,
} from "./capital";
import { LoanFundingDetail } from "./LoanFundingDetail";
import { CapitalActions, type Action } from "./CapitalActions";

type Panel =
  | { kind: "member"; person: Person }
  | { kind: "fund"; bucket: Bucket | "soma" }
  | { kind: "venture"; venture: Venture }
  | { kind: "withdrawal"; row: Withdrawal }
  | { kind: "settings" | "deposit" };
const palette = { fee: brand.forest, agasajo: "#9663AD", extra: "#356DA4", soma: "#AF7927" };
function Line({ label, value }: { label: string; value: number }) {
  return (
    <Row>
      <Text style={[s.small, { flex: 1 }]}>{label}</Text>
      <Text style={s.label}>{money(value)}</Text>
    </Row>
  );
}
function BalanceDetail({ balance }: { balance: Pick<Balance, "free" | "earned" | "lent"> }) {
  return (
    <>
      <Line label="Disponible" value={balance.free} />
      <Line label="En préstamos y actividades" value={balance.lent} />
      <Line label="Ganancia recibida" value={balance.earned} />
      {"contributed" in balance && <Line label="Aportes" value={Number(balance.contributed)} />}
    </>
  );
}
function Item({
  title,
  hint,
  value,
  open,
  color,
}: {
  title: string;
  hint?: string;
  value: number;
  open: () => void;
  color?: string;
}) {
  return (
    <Tap
      accessibilityRole="button"
      onPress={open}
      style={{ paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 10 }}
    >
      {color && <Dot color={color} />}
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={s.label}>{title}</Text>
        {hint && <Text style={s.small}>{hint}</Text>}
      </View>
      <Text style={s.label}>{money(value)}</Text>
      <Ionicons name="chevron-forward" size={16} color={brand.muted} />
    </Tap>
  );
}
type Tab = "funds" | "members" | "savings";
export function NativeCapital({ session, slug, end }: { session: Session; slug: string; end: () => void }) {
  const [onEnd] = useState(() => end);
  const [data, set] = useState<Capital>();
  const [tab, select] = useState<Tab>("funds");
  const [panel, show] = useState<Panel>();
  const [query, search] = useState("");
  const [limit, more] = useState(15);
  const [version, reload] = useState(0);
  const [loading, load] = useState(true);
  const [error, fail] = useState("");
  const [message, notify] = useState("");
  const path = "manage/groups/" + slug + "/capital/";
  const refresh = () => {
    load(true);
    fail("");
    notify("");
    reload((x) => x + 1);
  };
  useEffect(() => {
    let live = true;
    api<Capital>(path + "summary", session)
      .then((r) => {
        if (live) set(r);
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) onEnd();
        else {
          set(undefined);
          fail(e.message || "No se pudo consultar el capital.");
        }
      })
      .finally(() => {
        if (live) load(false);
      });
    return () => {
      live = false;
    };
  }, [session, path, version, onEnd]);
  if (!data)
    return loading ? (
      <ActivityIndicator style={{ flex: 1 }} color={brand.forest} />
    ) : (
      <Screen>
        <FormError text={error} />
        <GhostButton label="Reintentar" onPress={refresh} />
      </Screen>
    );
  const { books: b, settings: c } = data;
  if (!b.enabled)
    return (
      <Screen>
        <Note>Este grupo no utiliza bolsas de capital.</Note>
      </Screen>
    );
  const funds = { ...b.totals, soma: b.somaFund };
  const close = () => show(undefined);
  const done = (msg: string) => {
    close();
    refresh();
    notify(msg);
    void forgetCash(session.user.id, slug).catch(() => undefined);
  };
  const renderMore = (count: number) =>
    count > limit ? (
      <GhostButton label={"Ver más · " + (count - limit) + " restantes"} onPress={() => more(limit + 15)} />
    ) : null;
  const list = b.members.filter((m) => matches(m.name, query));
  const pending = data.withdrawals.filter((w) => w.status === "pending" || w.status === "approved");
  const history = data.withdrawals.filter((w) => !pending.includes(w));
  const withdrawal = (w: Withdrawal) => (
    <Item
      key={w.id}
      title={w.name}
      hint={statuses[w.status] + " · " + shortDay(w.created_at.slice(0, 10))}
      value={w.status === "approved" ? (w.remaining ?? 0) : (w.approved_amount ?? w.requested_amount)}
      open={() => show({ kind: "withdrawal", row: w })}
    />
  );
  const actions = (action: Action) => (
    <CapitalActions
      action={action}
      session={session}
      end={onEnd}
      data={data}
      path={path}
      done={done}
      close={close}
    />
  );
  const operations = (rows: Venture[]) =>
    rows
      .slice(0, limit)
      .map((v) => (
        <Item
          key={v.kind + v.id}
          title={v.title}
          value={v.principal}
          hint={[
            v.date && shortDay(v.date.slice(0, 10)),
            v.archived
              ? "Finalizada"
              : v.capitalReturned >= v.principal
                ? "Recuperado"
                : "Por recuperar " +
                  money((Math.round(v.principal * 100) - Math.round(v.capitalReturned * 100)) / 100),
          ]
            .filter(Boolean)
            .join(" · ")}
          open={() => show({ kind: "venture", venture: v })}
        />
      ));
  return (
    <Screen refreshing={loading} onRefresh={refresh}>
      <Segmented<Tab>
        adaptive
        value={tab}
        options={[
          { label: "Fondos", value: "funds" },
          { label: "Socios", value: "members" },
          ...(c.enabled || session.role === "admin" || data.withdrawals.length || data.deposits.length
            ? [
                {
                  label: pending.length ? "Ahorro (" + pending.length + ")" : "Ahorro",
                  value: "savings" as const,
                },
              ]
            : []),
        ]}
        onChange={(t) => {
          select(t);
          search("");
          more(15);
        }}
      />
      {message && <Note>{message}</Note>}
      {b.cycleClosed && (
        <Note>Cierre aprobado. Los saldos corresponden al momento anterior a las entregas del ciclo.</Note>
      )}
      {tab === "funds" ? (
        <>
          <Hero>
            <Eyebrow light>Disponible · {b.cycleYear}</Eyebrow>
            <BigMoney light value={b.cash} />
            <Text style={[s.label, { color: "white" }]}>
              En préstamos y actividades {money(total(b.totals, "lent") + b.somaFund.lent)}
            </Text>
          </Hero>
          <Card>
            <Eyebrow>Disponible por fondo</Eyebrow>
            {([...keys, "soma"] as const).map((k) => (
              <Item
                key={k}
                color={palette[k]}
                title={names[k]}
                value={funds[k].free}
                hint={funds[k].lent ? "En uso " + money(funds[k].lent) : undefined}
                open={() => show({ kind: "fund", bucket: k })}
              />
            ))}
          </Card>
          {b.warnings.map((w) => (
            <Note key={w.userId + w.bucket}>
              {w.name} · {names[w.bucket]} tiene saldo negativo de {money(w.free)}.
            </Note>
          ))}
          {b.ventures.length > 0 && (
            <Card>
              <Eyebrow>Operaciones financiadas</Eyebrow>
              {operations(b.ventures)}
              {renderMore(b.ventures.length)}
            </Card>
          )}
        </>
      ) : tab === "members" ? (
        <>
          <TextBox
            placeholder="Buscar socio"
            value={query}
            onChangeText={(t) => {
              search(t);
              more(15);
            }}
          />
          <Card>
            <Eyebrow>Disponible por socio · {list.length}</Eyebrow>
            {list.slice(0, limit).map((m) => (
              <Item
                key={m.userId}
                title={m.name}
                hint={
                  m.openWithdrawal
                    ? "Retiro en curso"
                    : total(m.buckets, "lent")
                      ? "En uso " + money(total(m.buckets, "lent"))
                      : undefined
                }
                value={total(m.buckets, "free")}
                open={() => show({ kind: "member", person: m })}
              />
            ))}
            {renderMore(list.length)}
            {!list.length && <Text style={s.small}>Sin coincidencias.</Text>}
          </Card>
        </>
      ) : (
        <>
          <Card>
            <Eyebrow>Ahorro extra disponible</Eyebrow>
            <BigMoney value={b.totals.extra.free} />
            <Text style={s.small}>
              {!c.enabled
                ? "Ahorro extra desactivado"
                : c.depositsPaused
                  ? "Depósitos pausados"
                  : "Mínimo " + money(c.minDeposit) + " · hasta " + monthLong(c.lastDepositMonth - 1)}
            </Text>
            {!b.cycleClosed &&
              c.enabled &&
              !c.depositsPaused &&
              (depositWindow(b.cycleYear, c.lastDepositMonth, data.today).open ? (
                <PrimaryButton label="Registrar depósito" onPress={() => show({ kind: "deposit" })} />
              ) : (
                <Note>Los depósitos empiezan en enero de {b.cycleYear}.</Note>
              ))}
            {!b.cycleClosed && session.role === "admin" && (
              <GhostButton
                label={c.enabled ? "Ajustes del ahorro" : "Configurar ahorro extra"}
                onPress={() => show({ kind: "settings" })}
              />
            )}
          </Card>
          {!!pending.length && (
            <Card>
              <Eyebrow>Retiros en curso</Eyebrow>
              {pending.map(withdrawal)}
            </Card>
          )}
          {!!history.length && (
            <Card>
              <Eyebrow>Retiros anteriores</Eyebrow>
              {history.slice(0, limit).map(withdrawal)}
              {renderMore(history.length)}
            </Card>
          )}
          {c.enabled || data.deposits.length ? (
            <Card>
              <Eyebrow>Depósitos · {data.deposits.length}</Eyebrow>
              {!data.deposits.length && <Text style={s.small}>Todavía no hay depósitos.</Text>}
              {data.deposits.slice(0, limit).map((d) => (
                <View key={d.voucher_id} style={{ paddingVertical: 8 }}>
                  <Line label={d.name} value={d.amount} />
                  <Text style={s.small}>
                    {[shortDay(d.date.slice(0, 10)), d.bank_name, d.transaction_id].filter(Boolean).join(" · ")}
                  </Text>
                </View>
              ))}
              {renderMore(data.deposits.length)}
            </Card>
          ) : null}
        </>
      )}
      {panel?.kind === "member" && (
        <Sheet fullHeight visible title={panel.person.name} onClose={close}>
          {keys.map((k) => (
            <Card key={k}>
              <Eyebrow>{names[k]}</Eyebrow>
              <BalanceDetail balance={panel.person.buckets[k]} />
            </Card>
          ))}
        </Sheet>
      )}
      {panel?.kind === "fund" && (
        <Sheet fullHeight visible title={names[panel.bucket]} onClose={close}>
          <Card>
            <BalanceDetail balance={funds[panel.bucket]} />
          </Card>
          {panel.bucket === "soma" && (
            <Note>
              Incluye el efectivo del grupo que no pertenece a las bolsas de los socios. La administración se
              consulta en Reportes.
            </Note>
          )}
          {b.ventures.some((v) => v.byBucket[panel.bucket] > 0) && (
            <Card>
              <Eyebrow>Financiado por este fondo</Eyebrow>
              {b.ventures
                .filter((v) => v.byBucket[panel.bucket] > 0)
                .slice(0, limit)
                .map((v) => (
                  <Item
                    key={v.kind + v.id}
                    title={v.title}
                    value={v.byBucket[panel.bucket]}
                    open={() => show({ kind: "venture", venture: v })}
                  />
                ))}
              {renderMore(b.ventures.filter((v) => v.byBucket[panel.bucket] > 0).length)}
            </Card>
          )}
        </Sheet>
      )}
      {panel?.kind === "venture" &&
        (panel.venture.kind === "activity" ? (
          actions(panel)
        ) : (
          <Sheet fullHeight visible title={panel.venture.title} onClose={close}>
            <LoanFundingDetail
              id={panel.venture.id}
              principal={panel.venture.principal}
              expected={{ recovered: panel.venture.capitalReturned, gain: panel.venture.earned }}
              context={{ session, slug, onSessionEnd: onEnd }}
            />
          </Sheet>
        ))}
      {panel && panel.kind !== "member" && panel.kind !== "venture" && panel.kind !== "fund" && actions(panel)}
    </Screen>
  );
}
