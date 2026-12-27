import { Renewals } from "../../../member/Renewals";
import { BusinessEntry } from "../../../business/BusinessEntry";
import { Managed } from "../../../member/Managed";
import { useMemo } from "react";
import { ActivityBell } from "../../../member/ActivityBell";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { useSession } from "../../../sessionContext";
import { GroupSummary } from "../../../member/GroupSummary";
import { usePanel } from "../../../member/MemberPanel";
import { panelGroups } from "../../../member/panelGroups";
import { GroupRow, PanelScreen } from "../../../member/PanelScreen";
import { todayEcuador } from "../../../member/finance/input";
import { weekdayLong } from "../../../member/format";
import { Card, Eyebrow, s } from "../../../member/ui";
import Tap from "../../../components/Tap";

export default function Home() {
  const { session } = useSession();
  const { groups, summaries, recent, setRecent, offline, refresh,
    accounts: { managed, failed }, services: { modules, data: catalog, failed: serviceError }
  } = usePanel();
  const { featured, payments, loans, previous } = useMemo(
    () => panelGroups(groups ?? [], summaries, recent),
    [groups, summaries, recent],
  );
  const summary = featured && summaries[featured.id];
  const name = session?.user.firstName?.trim().split(/\s+/)[0];
  return (
    <PanelScreen title="SOMA">
      <View style={s.row}>
        <View style={{flex:1}}>
        <Text style={s.small}>{weekdayLong(todayEcuador())}</Text>
        <Text style={[s.title, { fontSize: 30 }]}>{name ? `Hola, ${name}` : "Hola"}</Text>
        </View>
        {session && groups && <ActivityBell key={session.user.id} user={session.user.id} groups={[...groups, ...managed]} offline={offline} refresh={refresh} />}
      </View>
      {featured && <GroupSummary group={featured} data={summary?.data} savedAt={summary?.savedAt}
        onOpen={() => setRecent(featured.id)} unavailable={summary === null} />}
      {session && !session.offline && !offline && <Renewals key={session.user.id} session={session} home />}
      {modules.negocio && <BusinessEntry name={catalog?.shopName} expanded={groups?.length === 0 && !managed.length} />}
      {modules.finanzas && groups?.length === 0 && !managed.length && (
        <Card>
          <Tap accessibilityRole="button" onPress={()=>router.navigate("/socio/finanzas")} style={{gap:6,minHeight:48}}>
            <Text style={s.title}>Mis finanzas</Text>
            <Text style={s.text}>Consulta tu saldo y registra ingresos o gastos.</Text>
            <Text style={s.label}>Abrir finanzas →</Text>
          </Tap>
        </Card>
      )}
      {groups?.length === 0 && !managed.length && !offline && catalog && !modules.negocio && !modules.finanzas && (
        <Tap accessibilityRole="button" style={{paddingVertical:16}} onPress={()=>router.navigate("/socio/perfil")}>
          <Text style={s.title}>Explora los servicios de SOMA</Text>
          <Text style={s.text}>En Perfil puedes elegir un plan y consultar tus solicitudes.</Text>
        </Tap>
      )}
      {serviceError && !offline && <Tap accessibilityRole="button" onPress={refresh} style={{paddingVertical:14}}><Text style={s.label}>No se pudieron actualizar tus servicios. Reintentar</Text></Tap>}
      <Managed managed={managed} failed={failed} />
      {payments.length > 0 && <Eyebrow>Otros pagos · {payments.length}</Eyebrow>}
      {payments.slice(0, 2).map((group) => <GroupRow key={group.id} group={group} mode="payment" />)}
      {loans.length > 0 && <Eyebrow>Grupos con préstamos · {loans.length}</Eyebrow>}
      {loans.slice(0, 1).map((group) => <GroupRow key={group.id} group={group} mode="loan" />)}
      {previous && <Eyebrow>Último grupo consultado</Eyebrow>}
      {previous && <GroupRow group={previous} />}
      {!!groups && groups.length > 1 && (
        <Tap accessibilityRole="button" onPress={() => router.navigate("/socio/grupos")} style={{ paddingVertical: 16 }}>
          <Text style={[s.label, { textAlign: "center" }]}>Ver todos mis grupos ({groups.length})</Text>
        </Tap>
      )}
    </PanelScreen>
  );
}
