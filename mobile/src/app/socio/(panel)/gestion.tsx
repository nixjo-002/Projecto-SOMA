import { managedGroups } from "../../../member/panelGroups";
import { Text } from "react-native";
import { usePanel } from "../../../member/MemberPanel";
import { GroupRow, PanelScreen } from "../../../member/PanelScreen";
import { s } from "../../../member/ui";

export default function Manage() {
  const { groups, offline } = usePanel();
  const managed = managedGroups(groups ?? []);
  return (
    <PanelScreen title="Administración">
      <Text style={s.text}>{offline ? "Conéctate a internet para administrar." : groups && managed.length === 0 ? "No administras ningún grupo." : "Elige el grupo que quieres administrar."}</Text>
      {managed.map((group) => <GroupRow key={group.id} group={group} mode="admin" />)}
    </PanelScreen>
  );
}
