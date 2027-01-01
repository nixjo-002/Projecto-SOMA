import { createListMemory, useListField, useListPosition } from "../components/listMemory";
import { usePanelRead } from "./usePanelRead";
import { useTabPreferences } from "../components/TabPreferences";
import { ordered } from "../tabOrder";
import { useMemo, useCallback, useState, useEffect, useRef } from "react";
import { ActivityIndicator, BackHandler, FlatList, Text, View } from "react-native";
import { api, ApiError } from "../api";
import { brand } from "../brand";
import { Option, type Access } from "./DirectoryKit";
import { match } from "./roster";
import { Empty, s, Divider } from "../member/ui";
import { money, longDay } from "../member/format";
import {
  FinanceOwner,
  TextBox,
  Segmented,
  FormError,
  Note,
  GhostButton,
} from "../member/finance/kit";
import { todayEcuador, requestId, shiftPeriod } from "../member/finance/input";
import { FinanceDialog, type Dialog } from "../member/finance/forms";
import { FinanceNav, financeTabs } from "../member/finance/FinanceNav";
import MemberFinance, { PendingMonth, ALL_MOVES, type FinanceTab, type MoveFilter } from "../member/MemberFinance";
import type { MyFinance } from "../member/finance/types";
import { personalPanel, personalRoot, type InterestDetails } from "./personal";
import { PersonalInterest } from "./PersonalInterest";

type Profile = { id: string; name: string; balance: number; since: string };
type Dashboard = MyFinance & { ownerName: string; interest?: InterestDetails };
type Props = Access & { navigate: (path: string) => void };
function useAccountData<T>(props: Access, path: string) {
  const panel = usePanelRead<T>(props.session, path, props.end);
  const refresh = () => panel.refresh();
  const feedback = panel.error ? (
    <>
      <FormError text={panel.error} />
      <GhostButton label="Reintentar" onPress={refresh} />
    </>
  ) : null;
  return {
    ...panel, feedback, refresh,
    afterSave: () => panel.refresh("saved"),
    loading: feedback ?? <ActivityIndicator color={brand.forest} />,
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
  const { data, loading, refresh, pulling, feedback } = useAccountData<(Profile | ManagedShop)[]>(
    props,
    business ? "manage/business" : personalRoot,
  );
  const [q, search] = useListField<string>(props.area, "");
  const position = useListPosition(props.area);
  if (!data) return loading;
  const rows = data.filter((p) => match(p.name + " " + ("shop" in p ? (p.shop ?? "") : ""), q));
  return (
    <>
      <TextBox
        value={q}
        onChangeText={search}
        placeholder={business ? "Buscar negocio o titular" : "Buscar por nombre o apellido"}
      />
      {feedback}
      <FlatList {...position}
        data={rows}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        refreshing={pulling}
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
  // PersonalDetail se monta por sesión y titular. No conservar importes entre meses.
  const [header, remember] = useState<{ name: string; cash: boolean }>();
  const root = personalRoot + "/" + props.id;
  const { data, refresh, loading, pulling, afterSave, feedback, blocked, previewing, denied } = useAccountData<Dashboard>(props, root + "?month=" + month);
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
  const positions = useMemo(() => createListMemory(JSON.stringify([props.id, props.session.sessionId, month])), [month, props.session.sessionId, props.id]);
  const position = useListPosition(tab === "movements" ? tab + "-" + account : tab, positions);
  const lock = useRef(false);
  const key = useRef("");
  const today = todayEcuador();
  const go = useCallback((next: FinanceTab, criteria?: MoveFilter) => {
    if (criteria) {
      positions.offsets.delete("movements-bank");
      positions.offsets.delete("movements-cash");
      filter(criteria);
    }
    select(next);
    tell("");
  }, [positions]);
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (lock.current) return true;
      if (tab !== "summary") go("summary");
      else props.navigate(personalPanel);
      return true;
    });
    return () => listener.remove();
  });
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => tell(""), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  const selectMonth = useCallback((next: string) => {
    if (data) remember({ name: data.ownerName, cash: !!data.cash_view });
    change(next);
    filter(ALL_MOVES);
    tell("");
  }, [data]);
  const onMonth = useCallback((delta: number) => selectMonth(shiftPeriod(month, delta)), [selectMonth, month]);
  const start = useCallback((form: Dialog) => {
    if (blocked && form.type !== "movement") return;
    key.current = requestId();
    open(form);
  }, [blocked]);
  async function request(path: string, body?: object, method?: "POST" | "PUT" | "DELETE") {
    if (blocked && body && path !== "transactions") throw Error("Actualiza los saldos antes de continuar.");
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
        if ("occurredOn" in body && typeof body.occurredOn === "string") {
          const next = body.occurredOn.slice(0, 7);
          if (next !== month) {
            choose("account" in body && body.account === "cash" ? "cash" : "bank");
            selectMonth(next);
            go("movements");
          }
        }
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
    afterSave();
  }
  if (denied && header) remember(undefined);
  if (!data && (!header || denied))
    return <View style={{ flex: 1, justifyContent: "center", padding: 18, gap: 14 }}>{loading}</View>;
  const owner = data?.ownerName ?? header?.name ?? "";
  return (
    <FinanceOwner.Provider value={owner}>
      <View style={{ flex: 1 }}>
        <Text
          style={[s.label, { paddingHorizontal: 18, paddingVertical: 10, backgroundColor: brand.surface }]}
        >
          {owner}
        </Text>
        {blocked && (
          <View style={{ paddingHorizontal: 18, paddingVertical: 8, backgroundColor: brand.goldWash }}>
            <Text accessibilityLiveRegion="polite" style={s.label}>
              {previewing
                ? (feedback ? "No se pudo verificar el saldo." : "Actualizando el saldo…")
                : (feedback ? "Cambio guardado. Falta actualizar el saldo." : "Cambio guardado. Actualizando el saldo…")}
            </Text>
            {feedback && <GhostButton label="Actualizar saldo" onPress={refresh} />}
          </View>
        )}
        <FinanceNav more={more} setMore={setMore} data={data} tab={tab} select={go} />
        <View style={{ flex: 1, opacity: blocked ? 0.55 : 1 }} pointerEvents={blocked ? "none" : "auto"} accessibilityElementsHidden={blocked} importantForAccessibility={blocked ? "no-hide-descendants" : "auto"}>
        <MemberFinance
          position={position}
          refreshing={pulling}
          onRefresh={() => {
            tell("");
            refresh();
          }}
          data={data}
          tab={tab}
          onTab={go}
          today={today}
          moves={moves}
          onMoves={filter}
          account={account}
          onAccount={choose}
          open={start}
          onMonth={onMonth}
        >
          {data && !blocked && feedback}
          {!data && (tab === "movements" ?
            <PendingMonth month={month} today={today} account={account} cash={!!header?.cash} onMonth={onMonth} failure={feedback} /> : loading)}
          {tab === "interest" && data?.interest && (
            <PersonalInterest manageHolidays hasManagedCapital={!!data.linked_groups.length || !!data.summary.soma_fund} interest={data.interest} today={today} request={request} done={done} />
          )}
        </MemberFinance>
        </View>
        {!!notice && !blocked && !feedback && (
          <View pointerEvents="none" style={{ position: "absolute", bottom: 18, left: 18, right: 18, backgroundColor: brand.surface, borderRadius: 14 }}>
            <Note>{notice}</Note>
          </View>
        )}
        {dialog && data && (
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
