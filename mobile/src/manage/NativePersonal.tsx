import { useTabPreferences } from "../components/TabPreferences";
import { ordered } from "../tabOrder";
import { useState, useEffect, useRef } from "react";
import { ActivityIndicator, BackHandler, FlatList, Text, View, type ScrollView } from "react-native";
import { api, ApiError } from "../api";
import { brand } from "../brand";
import { Option, type Access } from "./DirectoryKit";
import { match } from "./roster";
import { Empty, Screen, s, Divider } from "../member/ui";
import { money, longDay } from "../member/format";
import {
  FinanceOwner,
  TextBox,
  Segmented,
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
import { personalPanel, personalRoot, type InterestDetails } from "./personal";
import { PersonalInterest } from "./PersonalInterest";

type Profile = { id: string; name: string; balance: number; since: string };
type Dashboard = MyFinance & { ownerName: string; interest?: InterestDetails };
type Props = Access & { navigate: (path: string) => void };
function useAccountData<T>(props: Access, path: string) {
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
export type ManagedShop = { id: string; name: string; shop: string | null; web: boolean };
type DirectoryProps = Props & {
  area: "finance" | "business";
  select: (area: "finance" | "business") => void;
  enter: (account: ManagedShop) => void;
};

export function PersonalList(props: DirectoryProps) {
  return (
    <View style={{ flex: 1, paddingHorizontal: 18, paddingTop: 12, gap: 12 }}>
      <Segmented<DirectoryProps["area"]>
        adaptive
        value={props.area}
        onChange={props.select}
        options={[
          { label: "Finanzas", value: "finance" },
          { label: "Negocios", value: "business" },
        ]}
      />
      <AccountList key={props.area} {...props} />
    </View>
  );
}

function AccountList(props: DirectoryProps) {
  const business = props.area === "business";
  const { data, loading, refresh } = useAccountData<(Profile | ManagedShop)[]>(
    props,
    business ? "manage/business" : personalRoot,
  );
  const [q, search] = useState("");
  if (!data) return loading;
  const rows = data.filter((p) => match(p.name + " " + ("shop" in p ? (p.shop ?? "") : ""), q));
  return (
    <>
      <TextBox
        value={q}
        onChangeText={search}
        placeholder={business ? "Buscar negocio o titular" : "Buscar por nombre o apellido"}
      />
      <FlatList
        data={rows}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        refreshing={false}
        onRefresh={refresh}
        ItemSeparatorComponent={Divider}
        ListEmptyComponent={
          <Empty
            title={
              data.length
                ? "Sin coincidencias"
                : business
                  ? "Aún no hay negocios con acceso"
                  : "Aún no hay cuentas activas"
            }
          />
        }
        renderItem={({ item: p }) =>
          "shop" in p ? (
            <Option
              title={p.shop || p.name}
              icon="storefront-outline"
              sub={(p.shop ? p.name : "Sin configurar") + " · " + (p.web ? "Gestión + Web" : "Gestión")}
              onPress={() => props.enter(p)}
            />
          ) : (
            <Option
              title={p.name}
              icon="wallet-outline"
              sub={money(p.balance) + " · Desde el " + longDay(p.since, "0000")}
              onPress={() => props.navigate(personalPanel + "/" + p.id)}
            />
          )
        }
      />
    </>
  );
}
export function PersonalDetail(props: Props & { id: string }) {
  const [month, change] = useState(todayEcuador().slice(0, 7));
  const root = personalRoot + "/" + props.id;
  const { data, refresh, loading } = useAccountData<Dashboard>(props, root + "?month=" + month);
  const { orders } = useTabPreferences();
  const [first] = ordered(
    financeTabs.map((item) => item.id),
    orders.finance,
  );
  const [more, setMore] = useState(first === "more");
  const [tab, select] = useState<FinanceTab>(first === "more" ? "summary" : first);
  const [account, choose] = useState<"cash" | "bank">("bank");
  const [moves, filter] = useState<MoveFilter>(ALL_MOVES);
  const [dialog, open] = useState<Dialog | null>(null);
  const [notice, tell] = useState("");
  const scroll = useRef<ScrollView>(null);
  const lock = useRef(false);
  const key = useRef("");
  const today = todayEcuador();
  const go = (next: FinanceTab, criteria = ALL_MOVES) => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    filter(criteria);
    select(next);
    tell("");
  };
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (lock.current) return true;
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
    refresh();
  }
  if (!data)
    return <View style={{ flex: 1, justifyContent: "center", padding: 18, gap: 14 }}>{loading}</View>;
  return (
    <FinanceOwner.Provider value={data.ownerName}>
      <View style={{ flex: 1 }}>
        <Text
          style={[s.label, { paddingHorizontal: 18, paddingVertical: 10, backgroundColor: brand.surface }]}
        >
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
      </View>
    </FinanceOwner.Provider>
  );
}
