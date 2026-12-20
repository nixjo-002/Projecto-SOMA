import {DemoGroup} from "../../../member/DemoGroup";
import { usePanel } from "../../../member/MemberPanel";
import { panelGroups } from "../../../member/panelGroups";
import { GroupCard, PanelScreen } from "../../../member/PanelScreen";
import { Eyebrow } from "../../../member/ui";

export default function Groups() {
  const { groups, summaries } = usePanel();
  const { open, closed } = panelGroups(groups ?? [], summaries);
  return (
    <PanelScreen title="Mis grupos">
      {open.length > 0 && <Eyebrow>Grupos · {open.length}</Eyebrow>}
      {open.map((group) => <GroupCard key={group.id} group={group} />)}
      {closed.length > 0 && <Eyebrow>Con cierre aprobado · {closed.length}</Eyebrow>}
      {closed.map((group) => <GroupCard key={group.id} group={group} />)}
      {__DEV__ && <DemoGroup />}
    </PanelScreen>
  );
}
