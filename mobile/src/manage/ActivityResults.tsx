import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { api, ApiError } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { GhostButton, Sheet } from "../member/finance/kit";
import { money } from "../member/format";
import { Card, Divider, Empty, Row, s } from "../member/ui";
import { LoanFundingDetail } from "./LoanFundingDetail";
import type { MovementContext } from "./MovementPayment";

type Activity = {
  id: string; name: string; archived: boolean; cost: number; funded: number;
  payments: number; sales: number; recovered: number; gain: number;
};

function Amount({ label, value }: { label: string; value: number }) {
  return <Row><Text style={[s.text, { flex: 1 }]}>{label}</Text><Text selectable style={s.label}>{money(value)}</Text></Row>;
}

function ActivityCard({ item, context }: { item: Activity; context: MovementContext }) {
  const [open, toggle] = useState(false);
  const gap = (Math.round(item.cost * 100) - Math.round(item.recovered * 100)) / 100;
  const label = gap > 0 ? item.archived ? "Pérdida" : "Por recuperar" : "Ganancia";
  return (
    <Card>
      <Tap accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => toggle(!open)}
        style={{ gap: 8, paddingVertical: 6 }}>
        <Row>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>{item.name}</Text>
            <Text style={s.small}>{item.archived ? "Archivada" : "Activa"} · Inversión {money(item.cost)}</Text>
          </View>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={20} color={brand.forest} />
        </Row>
        <Amount label={label} value={gap > 0 ? gap : item.gain} />
      </Tap>
      {open && <>
        <Divider />
        <Amount label="Cobros a socios" value={item.payments} />
        <Amount label="Ventas externas" value={item.sales} />
        <Amount label="Capital recuperado" value={item.recovered} />
        {gap > 0 && <Amount label="Ganancia" value={item.gain} />}
        {item.cost === 0 ? <Text style={s.small}>Sin inversión inicial.</Text> :
          item.funded !== item.cost ?
            <Text style={s.small}>Financiación registrada por {money(item.funded)}. Falta conciliar la inversión para mostrar los aportes.</Text> :
            <LoanFundingDetail id={item.id} principal={item.cost} context={context} activity={item} />}
      </>}
    </Card>
  );
}

export function ActivityResults({ context, year, close }: { context: MovementContext; year: number; close: () => void }) {
  const { session, slug, onSessionEnd } = context;
  const [rows, show] = useState<Activity[]>();
  const [failed, fail] = useState(false);
  const [version, reload] = useState(0);
  useEffect(() => {
    let active = true;
    api<Activity[]>("manage/groups/" + encodeURIComponent(slug) + "/activities", session).then(data => {
      if (active) show(data);
    }).catch(error => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 401) onSessionEnd();
      else fail(true);
    });
    return () => { active = false; };
  }, [session, slug, onSessionEnd, version]);
  return (
    <Sheet visible fullHeight title="Actividades" subtitle={"Ciclo completo · " + year} onClose={close}>
      {failed ? <>
        <Text selectable style={s.fine}>No se pudieron consultar las actividades.</Text>
        <GhostButton label="Reintentar" onPress={() => { fail(false); reload(version + 1); }} />
      </> : !rows ? <ActivityIndicator /> : !rows.length ?
        <Empty title="Sin actividades" text="El grupo aún no registra actividades en este ciclo." /> :
        <>
          <Text style={s.small}>El filtro de fechas de Caja no se aplica aquí. Los cobros recuperan primero la inversión. Solo el excedente cuenta como ganancia.</Text>
          {rows.map(item => <ActivityCard key={item.id} item={item} context={context} />)}
        </>}
    </Sheet>
  );
}
