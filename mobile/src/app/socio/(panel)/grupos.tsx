import { usePanel } from "../../../member/MemberPanel";
import { panelGroups } from "../../../member/panelGroups";
import { GroupRow, PanelScreen } from "../../../member/PanelScreen";
import { Eyebrow } from "../../../member/ui";

export default function Groups() {
  const { groups, summaries } = usePanel();
  const { open, closed } = panelGroups(groups ?? [], summaries);
  return (
    <PanelScreen title="Mis grupos">
      {open.length > 0 && <Eyebrow>Grupos · {open.length}</Eyebrow>}
      {open.map((group) => <GroupRow key={group.id} group={group} />)}
      {closed.length > 0 && <Eyebrow>Con cierre aprobado · {closed.length}</Eyebrow>}
      {closed.map((group) => <GroupRow key={group.id} group={group} />)}
    </PanelScreen>
  );
}
