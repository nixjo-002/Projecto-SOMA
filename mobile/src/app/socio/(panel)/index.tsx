import { TeamInbox } from "../../../business/TeamInbox";
import { Renewals } from "../../../member/Renewals";
import { HomeServices } from "../../../member/HomeServices";
import { Managed } from "../../../member/Managed";
import { useMemo, useCallback } from "react";
import { ActivityBell } from "../../../member/ActivityBell";
import { router, useFocusEffect } from "expo-router";
import { Text, View } from "react-native";
import { useSession } from "../../../sessionContext";
import { GroupSummary } from "../../../member/GroupSummary";
import { usePanel } from "../../../member/MemberPanel";
import { panelGroups } from "../../../member/panelGroups";
import { GroupRow, PanelScreen } from "../../../member/PanelScreen";
import { todayEcuador } from "../../../member/finance/input";
import { weekdayLong } from "../../../member/format";
import { Hero, Eyebrow, s } from "../../../member/ui";
import Tap from "../../../components/Tap";

export default function Home() {
  const { session } = useSession();
  const {
    groups,
    summaries,
    recent,
    setRecent,
    offline,
    refreshing,
    refresh,
    accounts: { managed, failed },
    services: { modules, data: catalog, failed: serviceError, refreshIfChanged },
  } = usePanel();
  useFocusEffect(
    useCallback(() => {
      refreshIfChanged();
    }, [refreshIfChanged]),
  );
  const { featured, payments, loans, previous } = useMemo(
    () => panelGroups(groups ?? [], summaries, recent),
    [groups, summaries, recent],
  );
  const summary = featured && summaries[featured.id];
  const name = session?.user.firstName?.trim().split(/\s+/)[0];
  return (
    <PanelScreen title="SOMA">
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Text style={s.small}>{weekdayLong(todayEcuador())}</Text>
          <Text style={[s.title, { fontSize: 30 }]}>{name ? `Hola, ${name}` : "Hola"}</Text>
        </View>
        {session && (
          <ActivityBell
            key={session.user.id}
            session={session}
            user={session.user.id}
            access={{modules,catalog}}
            groups={[...(groups??[]), ...managed]}
            offline={offline}
            refresh={refresh}
          />
        )}
      </View>
      {featured && (
        <GroupSummary
          group={featured}
          data={summary?.data}
          savedAt={summary?.savedAt}
          onOpen={() => setRecent(featured.id)}
          unavailable={summary === null}
        />
      )}
      {session && !session.offline && !offline && <Renewals key={session.user.id} session={session} home />}
      {session && !session.offline && !offline && <TeamInbox key={"team-" + session.user.id} session={session} refreshing={refreshing} />}
      <HomeServices
        catalog={catalog}
        modules={modules}
        offline={offline || serviceError}
        hasGroup={!!featured || !!managed.length}
      />
      {groups?.length === 0 &&
        !managed.length &&
        !offline &&
        catalog &&
        !modules.negocio &&
        !modules.finanzas && (
          <Tap
            accessibilityRole="button"
            style={{ paddingVertical: 16 }}
            onPress={() => router.navigate("/socio/perfil")}
          >
            <Hero>
              <Eyebrow light>Para empezar</Eyebrow>
              <Text style={s.heroTitle}>¿Qué quieres organizar?</Text>
              <Text style={s.heroText}>
                Conoce los planes para tus finanzas o tu negocio. Puedes revisar precios antes de elegir.
              </Text>
              <Text style={[s.label, { color: "white", marginTop: 8 }]}>Ver servicios en Perfil →</Text>
            </Hero>
          </Tap>
        )}
      {serviceError && !offline && (
        <Tap accessibilityRole="button" onPress={refresh} style={{ paddingVertical: 14 }}>
          <Text style={s.label}>No se pudieron actualizar tus servicios. Reintentar</Text>
        </Tap>
      )}
      <Managed managed={managed} failed={failed} />
      {payments.length > 0 && <Eyebrow>Otros pagos · {payments.length}</Eyebrow>}
      {payments.slice(0, 2).map((group) => (
        <GroupRow key={group.id} group={group} mode="payment" />
      ))}
      {loans.length > 0 && <Eyebrow>Grupos con préstamos · {loans.length}</Eyebrow>}
      {loans.slice(0, 1).map((group) => (
        <GroupRow key={group.id} group={group} mode="loan" />
      ))}
      {previous && <Eyebrow>Último grupo consultado</Eyebrow>}
      {previous && <GroupRow group={previous} />}
      {!!groups && groups.length > 1 && (
        <Tap
          accessibilityRole="button"
          onPress={() => router.navigate("/socio/grupos")}
          style={{ paddingVertical: 16 }}
        >
          <Text style={[s.label, { textAlign: "center" }]}>Ver todos mis grupos ({groups.length})</Text>
        </Tap>
      )}
    </PanelScreen>
  );
}
