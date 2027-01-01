import { useContext, useEffect, useEffectEvent, useState } from "react";
import { TabReads } from "./tabReadContext";
import { createPanelIdle } from "../components/panelIdle";
import { View } from "react-native";
import type { Session } from "../api";
import { cashToolsPath, groupPath, type managementLocation, nativePortfolioSlug, nativeReportSlug, nativeRoster, nativeSettings } from "../management";
import { GroupTab } from "./GroupTab";
import NativeCash from "./NativeCash";
import { NativePortfolio } from "./NativePortfolio";
import { NativeReports } from "./NativeReports";
import { NativeRoster } from "./NativeRoster";
import { NativeSettings } from "./NativeSettings";
import type { useNativeCash } from "./useNativeCash";

type Props = {
  loans?: boolean;
  inboxCash?: number;
  location: ReturnType<typeof managementLocation>;
  session: Session;
  cash: ReturnType<typeof useNativeCash>;
  navigate: (path: string) => void;
  end: () => void;
};

export function GroupLists(props: Props) {
  const { session, location } = props;
  if (!location?.group) return null;
  const scope = JSON.stringify([session.user.id, session.sessionId, session.role, session.offline, location.group]);
  return <GroupVisit key={scope} {...props} />;
}

function GroupVisit({ loans, inboxCash, location, session, cash, navigate, end }: Props) {
  const { warm } = useContext(TabReads);
  const currentTab = useEffectEvent(() => location?.tab);
  const group = location?.group;
  useEffect(() => {
    if (group && loans !== undefined) return warm(group, session, loans, currentTab() ?? "");
  }, [group, loans, session, warm]);
  const [idle] = useState(createPanelIdle);
  const primary = location?.tab === "pagos" || location?.tab === "prestamos" || location?.tab === "reportes"
    ? location.tab : undefined;
  const root = group && primary && location?.path === groupPath(group, primary) && !inboxCash ? primary : undefined;
  if (!location?.group) return null;
  const slug = location.group;
  const roster = nativeRoster(location);
  const reports = nativeReportSlug(location);
  const portfolio = nativePortfolioSlug(location);
  const main = cash.visible || !!reports || !!portfolio;
  const prepare = root && loans !== undefined && !session.offline ? { idle, slug, session, root } as const : undefined;
  const cashList = (
    <NativeCash key={inboxCash} initialMovements={!!inboxCash} session={session} slug={slug} search={cash.search}
      onTools={period => navigate(cashToolsPath(slug, period))}
      returnTo={cash.returnTo} remember={cash.remember} onSessionEnd={end} />
  );
  const reportList = <NativeReports session={session} slug={slug} navigate={navigate} end={end} />;
  return (
    <View onTouchStart={idle.start} onTouchEnd={idle.end} onTouchCancel={idle.end} style={main || nativeSettings(location) || roster ? { flex: 1 } : { display: "none" }}>
      <GroupTab cash target="pagos" prepare={prepare} preview={!cash.returnTo && cashList}>
        {cash.visible && cashList}
      </GroupTab>
      <GroupTab>
        {nativeSettings(location) && <NativeSettings route={location.path} session={session} slug={slug} navigate={navigate} end={end} />}
      </GroupTab>
      <GroupTab>
        {roster && <NativeRoster key={location.path} session={session} target={roster} navigate={navigate} end={end} />}
      </GroupTab>
      <GroupTab warm target="reportes" prepare={prepare} preview={reportList}>
        {reports && reportList}
      </GroupTab>
      <GroupTab warm target="prestamos" prepare={prepare} preview={loans &&
        <NativePortfolio key={groupPath(slug, "prestamos")} session={session} slug={slug} end={end} />}>
        {portfolio && <NativePortfolio key={location.path} session={session} slug={slug} review={location.review} end={end} />}
      </GroupTab>
    </View>
  );
}
