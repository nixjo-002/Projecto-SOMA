import { useTabPreferences } from "../components/TabPreferences";
import { ordered } from "../tabOrder";
import { useState, useEffect, useRef } from "react";
import { ActivityIndicator, BackHandler, FlatList, Text, View, type ScrollView } from "react-native";
import { api, ApiError } from "../api";
import { brand } from "../brand";
import { Option, useDirectory, type Access } from "./DirectoryKit";
import { match, type Candidate } from "./roster";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Empty, Screen, s, Divider } from "../member/ui";
import { money, longDay } from "../member/format";
import {
  FinanceOwner,
  TextBox,
  Sheet,
  Field,
  DateField,
  FormError,
  Note,
  PrimaryButton,
  GhostButton,
} from "../member/finance/kit";
import { todayEcuador, requestId, shiftPeriod } from "../member/finance/input";
import { FinanceDialog, type Dialog } from "../member/finance/forms";
import { FinanceNav, financeTabs } from "../member/finance/FinanceNav";
import MemberFinance, { ALL_MOVES, type FinanceTab, type MoveFilter } from "../member/MemberFinance";
import type { MyFinance } from "../member/finance/types";
import { personalPanel, personalRoot, openingAmount, type InterestDetails } from "./personal";
import { PersonalInterest } from "./PersonalInterest";

type Profile = { id: string; name: string; balance: number; since: string };
type Dashboard = MyFinance & { ownerName: string; interest?: InterestDetails };
type Props = Access & { navigate: (path: string) => void };
function useFinance<T>(props: Access, path: string) {
  const [data, display] = useState<T>();
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  const [end] = useState(() => props.end);
  const { session } = props;
  useEffect(() => {
    let live = true;
    api<T>(path, session)
      .then((r) => {
        if (live) display(r);
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) end();
        else fail(e.message || "No se pudo consultar la cuenta.");
      });
    return () => {
      live = false;
    };
  }, [session, end, path, attempt]);
  function refresh() {
    display(undefined);
    fail("");
    retry((v) => v + 1);
  }
  return {
    data,
    refresh,
    loading: error ? (
      <>
        <FormError text={error} />
        <GhostButton label="Reintentar" onPress={refresh} />
      </>
    ) : (
      <ActivityIndicator color={brand.forest} />
    ),
  };
}
export function PersonalList(props: Props) {
  const { data, loading, refresh } = useFinance<Profile[]>(props, personalRoot);
  const [q, search] = useState("");
  const [adding, add] = useState(false);
  const rows = data?.filter((p) => match(p.name, q)) ?? [];
  return (
    <View style={{ flex: 1, paddingHorizontal: 18, paddingTop: 12, gap: 12 }}>
      {!data ? (
        loading
      ) : (
        <>
          <TextBox value={q} onChangeText={search} placeholder="Buscar por nombre o apellido" />
          <FlatList
            data={rows}
            keyExtractor={(p) => p.id}
            keyboardShouldPersistTaps="handled"
            refreshing={false}
            onRefresh={refresh}
            ItemSeparatorComponent={Divider}
            ListEmptyComponent={<Empty title={data.length ? "Sin coincidencias" : "Aún no hay cuentas activas"} />}
            renderItem={({ item: p }) => (
              <Option
                title={p.name}
                icon="wallet-outline"
                sub={money(p.balance) + " · Desde el " + longDay(p.since, "0000")}
                onPress={() => props.navigate(personalPanel + "/" + p.id)}
              />
            )}
          />
          <View style={{ paddingBottom: 10 }}>
            <PrimaryButton label="Habilitar finanzas personales" onPress={() => add(true)} />
          </View>
          {adding && (
            <Activate
              {...props}
              profiles={data}
              close={() => {
                add(false);
                refresh();
              }}
            />
          )}
        </>
      )}
    </View>
  );
}
function Activate(props: Props & { profiles: Profile[]; close: () => void }) {
  const candidates = useDirectory<Candidate[]>(props, "candidates");
  const [q, search] = useState("");
  const [person, pick] = useState<Candidate>();
  const [balance, enter] = useState("0");
  const [day, date] = useState(todayEcuador);
  const [error, fail] = useState("");
  const [busy, set] = useState(false);
  const [uncertain, check] = useState(false);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const lock = useRef(false);
  const amount = openingAmount(balance);
  const active = new Set(props.profiles.map((p) => p.id));
  const rows = candidates.data?.filter((p) => !active.has(p.id) && match(p.name + " " + p.suffix, q));
  async function save() {
    if (!person || amount === null || lock.current) return;
    lock.current = true;
    set(true);
    fail("");
    try {
      if (uncertain) {
        const list = await api<Profile[]>(personalRoot, props.session);
        if (!list.some((p) => p.id === person.id)) {
          check(false);
          fail("La cuenta sigue inactiva. Revisa los datos antes de repetir el alta.");
          return;
        }
      } else
        await api(personalRoot + "/" + person.id + "/profile", props.session, {
          openingBalance: amount,
          openingBalanceDate: day,
        });
      props.navigate(personalPanel + "/" + person.id);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) props.end();
      else if (e instanceof ApiError && e.status > 0 && e.status < 500 && e.status !== 409) fail(e.message);
      else {
        check(true);
        fail("Comprueba si la cuenta está activa antes de repetir el alta.");
      }
    } finally {
      lock.current = false;
      set(false);
    }
  }
  return (
    <Sheet
      visible
      fullHeight
      busy={busy}
      title={person?.name || "Elegir persona"}
      pageKey={person?.id || "list"}
      onClose={props.close}
      onBack={
        person && !uncertain
          ? () => {
              pick(undefined);
              enter("0");
              date(todayEcuador());
              fail("");
            }
          : undefined
      }
    >
      {!person ? (
        <>
          <TextBox value={q} onChangeText={search} placeholder="Nombre o últimos 4 de cédula" />
          {candidates.loading}
          {rows?.length === 0 && <Note>No hay personas disponibles con ese filtro.</Note>}
          {rows?.slice(0, 40).map((p) => (
            <Option key={p.id} title={p.name} sub={"Cédula ····" + p.suffix} onPress={() => pick(p)} />
          ))}
          {!!rows && rows.length > 40 && <Text style={s.small}>Busca por nombre para ver más resultados.</Text>}
        </>
      ) : (
        <>
          <Field
            label="Saldo bancario inicial"
            hint="Usa el saldo al comienzo del día elegido. Si partes de cero, deja 0."
          >
            <TextBox keyboardType="decimal-pad" value={balance} onChangeText={enter} editable={!uncertain} />
          </Field>
          <Field label="Fecha inicial">
            <DateField today={todayEcuador()} max={todayEcuador()} value={day} onChange={date} />
          </Field>
          <FormError text={error} />
          {uncertain ? (
            <PrimaryButton label="Comprobar estado" busy={busy} onPress={save} />
          ) : (
            <PrimaryButton
              disabled={amount === null}
              busy={busy}
              label="Habilitar cuenta"
              onPress={() =>
                ask({
                  title: "¿Habilitar finanzas personales?",
                  message:
                    person.name +
                    " · " +
                    money(amount ?? 0) +
                    " al " +
                    longDay(day, "0000") +
                    ". Si ya tenía historial, se conserva y se actualiza el saldo inicial.",
                  actions: [
                    { label: "Habilitar", onPress: save },
                    { label: "Cancelar", tone: "cancel" },
                  ],
                })
              }
            />
          )}
        </>
      )}
      <SomaDialog spec={dialog} onClose={() => ask(null)} />
    </Sheet>
  );
}
export function PersonalDetail(props: Props & { id: string }) {
  const [month, change] = useState(todayEcuador().slice(0, 7));
  const root = personalRoot + "/" + props.id;
  const { data, refresh, loading } = useFinance<Dashboard>(props, root + "?month=" + month);
  const { orders } = useTabPreferences();
  const [first] = ordered(financeTabs.map(item => item.id), orders.finance);
  const [more, setMore] = useState(first === "more");
  const [tab, select] = useState<FinanceTab>(first === "more" ? "summary" : first);
  const [account, choose] = useState<"cash" | "bank">("bank");
  const [moves, filter] = useState<MoveFilter>(ALL_MOVES);
  const [dialog, open] = useState<Dialog | null>(null);
  const [decision, ask] = useState<SomaDialogSpec | null>(null);
  const [error, fail] = useState("");
  const [notice, tell] = useState("");
  const [busy, wait] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const lock = useRef(false);
  const key = useRef("");
  const today = todayEcuador();
  const go = (next: FinanceTab, criteria = ALL_MOVES) => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    filter(criteria);
    select(next);
    tell("");
    fail("");
  };
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (busy) return true;
      if (tab !== "summary") go("summary");
      else props.navigate(personalPanel);
      return true;
    });
    return () => listener.remove();
  });
  function start(form: Dialog) {
    key.current = requestId();
    open(form);
  }
  async function request(path: string, body?: object, method?: "POST" | "PUT" | "DELETE") {
    if (body && lock.current) throw Error("Ya hay una operación en curso.");
    if (body) lock.current = true;
    try {
      const result = await api(
        root + "/" + path,
        props.session,
        path === "transactions" && body ? { ...body, requestId: key.current } : body,
        method,
      );
      if (path === "transactions" && body) {
        choose("account" in body && body.account === "cash" ? "cash" : "bank");
        if ("occurredOn" in body && typeof body.occurredOn === "string") change(body.occurredOn.slice(0, 7));
        go("movements");
      }
      return result;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) props.end();
      throw e;
    } finally {
      if (body) lock.current = false;
    }
  }
  function done(message: string) {
    open(null);
    tell(message);
    fail("");
    refresh();
  }
  async function disable() {
    wait(true);
    try {
      await request("remove", { confirmOwner: props.id });
      props.navigate(personalPanel);
    } catch {
      fail("No se pudo confirmar la desactivación. Actualiza la lista de cuentas.");
    } finally {
      wait(false);
    }
  }
  if (!data) return <View style={{ flex: 1, justifyContent: "center", padding: 18, gap: 14 }}>{loading}</View>;
  return (
    <FinanceOwner.Provider value={data.ownerName}>
      <View style={{ flex: 1 }}>
        <Text style={[s.label, { paddingHorizontal: 18, paddingVertical: 10, backgroundColor: brand.surface }]}>
          {data.ownerName}
        </Text>
        <FinanceNav more={more} setMore={setMore} data={data} tab={tab} select={go} />
        <Screen
          scrollRef={scroll}
          onRefresh={() => {
            tell("");
            refresh();
          }}
        >
          {!!notice && <Note>{notice}</Note>}
          <FormError text={error} />
          {tab === "movements" && (
            <PrimaryButton
              label="Registrar movimiento"
              onPress={() => start({ type: "movement", kind: "expense", account })}
            />
          )}
          {tab === "interest" && data.interest && (
            <PersonalInterest interest={data.interest} today={today} request={request} done={done} />
          )}
          <MemberFinance
            data={data}
            tab={tab}
            onTab={go}
            today={today}
            moves={moves}
            onMoves={filter}
            account={account}
            onAccount={choose}
            open={start}
            onMonth={(delta) => {
              refresh();
              change(shiftPeriod(month, delta));
              filter(ALL_MOVES);
              tell("");
            }}
          />
          {tab === "summary" && (
            <GhostButton
              disabled={busy}
              label="Desactivar gestión personal"
              onPress={() =>
                ask({
                  title: "¿Desactivar esta cuenta?",
                  message:
                    data.ownerName + " dejará de tener acceso a la gestión personal. Se conserva el historial.",
                  tone: "danger",
                  actions: [
                    { label: "Desactivar", tone: "danger", onPress: disable },
                    { label: "Cancelar", tone: "cancel" },
                  ],
                })
              }
            />
          )}
        </Screen>
        {dialog && (
          <FinanceDialog
            dialog={dialog}
            data={data}
            today={today}
            send={request}
            get={(path) => request(path)}
            onDone={done}
            onClose={() => open(null)}
            onSwitch={start}
          />
        )}
        <SomaDialog spec={decision} onClose={() => ask(null)} />
      </View>
    </FinanceOwner.Provider>
  );
}
