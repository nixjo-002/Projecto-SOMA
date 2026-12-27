import { Managed } from "../../../member/Managed";
import { useMemo } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { brand } from "../../../brand";
import { DemoGroup } from "../../../member/DemoGroup";
import { usePanel } from "../../../member/MemberPanel";
import { groupSections } from "../../../member/panelGroups";
import { GroupCard, PanelFrame, PanelScreen, PanelStatus } from "../../../member/PanelScreen";
import { Empty, Eyebrow, s } from "../../../member/ui";

export default function Groups() {
  const { accounts, groups, summaries, refreshing, refresh, error, savedAt } = usePanel();
  const { open, closed, rows } = useMemo(() => {
    const { open, closed } = groupSections(groups ?? [], summaries);
    return { open, closed, rows: open.concat(closed) };
  }, [groups, summaries]);
  const openTitle = open.length > 0 && <Eyebrow>En curso</Eyebrow>;
  const closedTitle = closed.length > 0 && <Eyebrow>Cierres aprobados</Eyebrow>;

  // En listas cortas la ventana de FlatList acaba montando todas las tarjetas igualmente.
  if (rows.length <= 10) {
    return (
      <PanelScreen title="Mis grupos">
        <Managed {...accounts} />
        {groups?.length === 0 && !accounts.managed.length && !error && (
          <Empty pose="notebook" title="Aún no tienes grupos" text="Cuando formes parte de un grupo, aquí verás tus aportes y el resumen del ciclo." />
        )}
        {openTitle}
        {open.map(group => <GroupCard key={group.id} group={group} />)}
        {closedTitle}
        {closed.map(group => <GroupCard key={group.id} group={group} />)}
        {__DEV__ && <DemoGroup />}
      </PanelScreen>
    );
  }

  return (
    <PanelFrame title="Mis grupos">
      <FlatList
        style={s.screen}
        contentContainerStyle={s.content}
        data={rows}
        keyExtractor={(group) => group.id}
        initialNumToRender={6}
        maxToRenderPerBatch={5}
        windowSize={5}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[brand.forest]} />}
        ListHeaderComponent={<>{error || savedAt ? <PanelStatus /> : null}<Managed {...accounts} /></>}
        renderItem={({ item, index }) => (
          <View style={{ gap: 14 }}>
            {index === 0 && openTitle}
            {index === open.length && closedTitle}
            <GroupCard group={item} />
          </View>
        )}
        ListFooterComponent={__DEV__ ? DemoGroup : null}
      />
    </PanelFrame>
  );
}
