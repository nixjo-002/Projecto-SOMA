import { accessLost } from "./usePanelRead";
import { ActivityResults } from "./ActivityResults";
import { LoanFundingDetail } from "./LoanFundingDetail";
import { MovementPayment, OpenMember, type MovementContext } from "./MovementPayment";
import Ionicons from "@expo/vector-icons/Ionicons";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Modal, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, ApiError } from "../api";
import { brand, display } from "../brand";
import Tap from "../components/Tap";
import { DateField, Field, GhostButton, PrimaryButton, Sheet, TextBox } from "../member/finance/kit";
import { longDay, money, shortDay } from "../member/format";
import { Card, Divider, Empty, Row, s } from "../member/ui";
import { categories, filterMovements, movementPosition, movementRows, type MovementSelection, type Category, type Movement, type Statement } from "./cashMovements";

// Solo la tarjeta abierta necesita las acciones y la selección actual del historial.
const MovementCard = memo(function MovementCard({ row, select, context }: {
  row: Movement;
  select: (id: string) => void;
  context?: MovementContext;
}) {
  const open = !!context;
  const { audit, entry } = row;
  const value = audit ? audit.total : entry.amount;
  const label = audit ? "Pago anulado" : entry.kind === "loan" ? "Préstamo" : entry.amount > 0 ? "Ingreso" : "Salida";
  return (
    <Card>
      <Tap accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => select(open ? "" : row.id)} style={s.row}>
        <View style={{ flex: 1, gap: 5 }}>
          <Text style={s.small}>{shortDay(row.day)} · {label}</Text>
          <Text style={s.label} numberOfLines={open ? undefined : 2}>{row.title}</Text>
        </View>
        <Text style={[s.amount, { color: audit ? brand.muted : entry.amount > 0 ? brand.forest : brand.ink }]}>
          {entry && entry.amount > 0 ? "+" : ""}{value == null ? "Sin importe" : money(value)}
        </Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={17} color={brand.muted} />
      </Tap>
      {context && <>
        <Divider />
        {audit ? <>
          <Text style={s.small}>Anulado por {audit.actor} · {audit.time}</Text>
          <Text style={s.text}>{audit.reason}</Text>
          {audit.people.map((person, i) => (
            <Row key={i}>
              <View style={{ flex: 1 }}>
                {person.memberId ? <OpenMember label={person.name} onPress={() => context.onMember(person.memberId!, "history")} />
                  : <Text style={s.text}>{person.name}</Text>}
              </View>
              <Text style={s.label}>{person.amount == null ? "Sin importe" : money(person.amount)}</Text>
            </Row>
          ))}
          <Text style={s.small}>El pago ya se retiró de los ingresos. No genera otra salida.</Text>
        </> : <>
          {entry.kind === "payment" && <MovementPayment id={entry.id} amount={entry.amount} context={context} />}
          {entry.kind === "loan" && <LoanFundingDetail key={entry.id + ":" + entry.amount} id={entry.id.slice(2)} principal={-entry.amount} context={context} />}
          {entry.kind === "loan" && entry.memberId && (
            <OpenMember label="Ver préstamos del socio" onPress={() => context.onMember(entry.memberId!, "loans")} />
          )}
          {entry.kind !== "loan" && !!entry.detail && <Text style={s.small}>{entry.detail}</Text>}
          <Row>
            <Text style={[s.text, { flex: 1 }]}>Saldo del grupo tras el movimiento</Text>
            <Text style={s.label}>{money(entry.balanceAfter)}</Text>
          </Row>
        </>}
      </>}
    </Card>
  );
});

type Props = MovementContext & {
  revision?: number;
  backLabel?: string;
  initial?: MovementSelection;
  message: React.ReactNode;
  remember: (selection: MovementSelection) => void;
  today: string; onClose: () => void; children?: React.ReactNode };
export function MovementHistory({ revision = 0, backLabel = "Volver a Caja", initial, remember, message, today, onClose, children, ...context }: Props) {
  const { session, slug, onSessionEnd } = context;
  const insets = useSafeAreaInsets();
  const [data, show] = useState<Statement>();
  const [error, fail] = useState("");
  const [refreshing, wait] = useState(true);
  const [version, reload] = useState(0);
  const [activities, setActivities] = useState(false);
  const [query, search] = useState(initial?.query ?? "");
  const [category, choose] = useState<Category>(initial?.category ?? "Todos");
  const [selected, select] = useState(initial?.selected ?? "");
  const [range, apply] = useState(initial?.range ?? { from: "", to: "" });
  const [draft, edit] = useState<typeof range>();
  useEffect(() => {
    let active = true;
    api<Statement>("manage/groups/" + encodeURIComponent(slug) + "/movements", session).then(result => {
      if (active) { show(result); fail(""); }
    }).catch(e => {
      if (!active) return;
      if (accessLost(e)) show(undefined);
      if (e instanceof ApiError && e.status === 401) onSessionEnd();
      else fail(e instanceof Error ? e.message : "No se pudo consultar la caja.");
    }).finally(() => { if (active) wait(false); });
    return () => { active = false; };
  }, [session, slug, version, revision, onSessionEnd]);
  const rows = useMemo(() => data ? movementRows(data) : [], [data]);
  const { visible, income, outflow } = useMemo(
    () => filterMovements(rows, category, query, range.from, range.to), [category, query, range, rows],
  );
  const list = useRef<FlatList<Movement>>(null);
  const restore = useRef(!!initial?.selected);
  const position = useMemo(() => movementPosition(visible, selected), [visible, selected]);
  const restoreRow = () => {
    if (!restore.current || !list.current) return;
    restore.current = false;
    if (position.index >= 0) list.current.scrollToIndex({ index: position.index, animated: false });
  };
  const detailContext: MovementContext = {
    ...context,
    version: version + ":" + revision,
    onMember: (id, tab) => {
      remember({ query, category, selected, range });
      context.onMember(id, tab);
    },
  };
  const min = data?.year + "-01-01";
  const max = data?.year + "-12-31";
  const dated = !!(range.from || range.to);
  const filtered = !!query.trim() || dated || category !== "Todos";
  const refresh = () => { wait(true); reload(v => v + 1); };
  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, backgroundColor: brand.paper, paddingTop: insets.top + 6 }}>
        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          <Row>
            <Tap accessibilityRole="button" accessibilityLabel={backLabel} onPress={onClose} style={{ paddingVertical: 12, paddingRight: 10 }}>
              <Ionicons name="arrow-back" size={24} color={brand.forest} />
            </Tap>
            <Text style={{ flex: 1, fontFamily: display, color: brand.ink, fontSize: 23 }}>Movimientos</Text>
            {data && <Text style={s.label}>{data.year}</Text>}
          </Row>
          {message}
          {!!error && <Text style={s.fine}>{error}</Text>}
          {data && <>
            <Row>
              <View style={{ flex: 1 }}>
                <TextBox value={query} onChangeText={search} accessibilityLabel="Buscar socio o movimiento"
                  autoCorrect={false} placeholder="Buscar socio o movimiento" returnKeyType="search" />
              </View>
              <Tap accessibilityRole="button" accessibilityLabel="Filtrar por fechas" onPress={() => edit(range)}
                style={{ padding: 13, backgroundColor: dated ? brand.forest : "white", borderRadius: 14 }}>
                <Ionicons name="calendar-outline" size={22} color={dated ? "white" : brand.forest} />
              </Tap>
            </Row>
            {dated && <Tap accessibilityRole="button" onPress={() => apply({ from: "", to: "" })} style={s.row}>
              <Text style={s.label}>{longDay(range.from || min)} – {longDay(range.to || max)}</Text>
              <Ionicons name="close-circle" size={20} color={brand.muted} />
            </Tap>}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
              {categories.map(type => (
                <Tap key={type} accessibilityRole="button" accessibilityState={{ selected: category === type }}
                  onPress={() => choose(type)} style={{ backgroundColor: category === type ? brand.forest : "white",
                    borderRadius: 24, flexGrow: 1, width: "30%", alignItems: "center", paddingHorizontal: 5, paddingVertical: 12 }}>
                  <Text style={[s.label, { color: category === type ? "white" : brand.forest }]}>{type}</Text>
                </Tap>
              ))}
              <Tap accessibilityRole="button" onPress={() => setActivities(true)}
                style={{ flexGrow: 1, width: "30%", alignItems: "center", paddingVertical: 12, backgroundColor: "white", borderRadius: 24 }}>
                <Text style={s.label}>Actividades</Text>
              </Tap>
            </View>
          </>}
        </View>
        {!data ? refreshing ? <ActivityIndicator /> : <GhostButton label="Reintentar" onPress={refresh} /> :
          <FlatList ref={list} data={visible}
            onContentSizeChange={restoreRow}
            onScrollToIndexFailed={({ index, averageItemLength }) => {
              list.current?.scrollToOffset({ offset: averageItemLength * index, animated: false });
            }}
            keyExtractor={row => row.id} refreshing={refreshing} onRefresh={refresh}
            initialNumToRender={8} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
            contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 24 }}
            ListHeaderComponent={<View style={{ gap: 10 }}>
              {position.missing && <Text accessibilityRole="alert" style={s.fine}>
                El movimiento seleccionado ya no aparece en estos resultados.
              </Text>}
              {category !== "Anulaciones" && <View style={{ backgroundColor: brand.forestDeep, borderRadius: 20, padding: 16, gap: 10 }}>
                <Text style={{ color: "white" }}>Saldo del ciclo · {money(data.balance)}</Text>
                <Row>
                  {([["Ingresos", income], ["Salidas", outflow]] as const).map(([name, amount]) => (
                    <View key={name} style={{ flex: 1, gap: 2 }}>
                      <Text style={{ color: brand.goldSoft }}>{name}{filtered ? " del filtro" : ""}</Text>
                      <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontFamily: display, fontSize: 22, color: "white" }}>{money(amount)}</Text>
                    </View>
                  ))}
                </Row>
              </View>}
              <Text style={s.small}>{visible.length} {visible.length === 1 ? "registro" : "registros"} · {category === "Anulaciones" ? "Sin efecto adicional en caja" :
                filtered ? "Selección actual" : "Más recientes primero"}</Text>
            </View>}
            ListEmptyComponent={<Empty title="Sin movimientos" text="No hay registros para esta selección." />}
            renderItem={({ item }) => <MovementCard row={item} select={select}
              context={selected === item.id ? detailContext : undefined} />} />
        }
        {activities && data && <ActivityResults context={detailContext} year={data.year} close={() => setActivities(false)} />}
        {children}
        {draft && <Sheet visible title="Fechas del ciclo" subtitle={String(data?.year)} onClose={() => edit(undefined)}>
          <Field label="Desde"><DateField optional today={today} cycleStart={draft.from || rows[0]?.day || min} min={min} max={draft.to || max}
            value={draft.from} onChange={from => edit({ ...draft, from })} /></Field>
          <Field label="Hasta"><DateField optional today={today} cycleStart={draft.from || rows[0]?.day || min} min={draft.from || min} max={max}
            value={draft.to} onChange={to => edit({ ...draft, to })} /></Field>
          <PrimaryButton label="Aplicar fechas" onPress={() => { apply(draft); edit(undefined); }} />
          <GhostButton label="Todo el ciclo" onPress={() => { apply({ from: "", to: "" }); edit(undefined); }} />
        </Sheet>}
      </View>
    </Modal>
  );
}
