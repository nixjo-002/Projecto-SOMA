import { useContext, useEffect, useEffectEvent } from "react";
import { TabReads } from "./tabReadContext";
import { View } from "react-native";
import type { Session } from "../api";
import { cashToolsPath, type managementLocation, nativePortfolioSlug, nativeReportSlug, nativeRoster, nativeSettings } from "../management";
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

export function GroupLists({ loans, inboxCash, location, session, cash, navigate, end }: Props) {
  const { warm } = useContext(TabReads);
  const currentTab = useEffectEvent(() => location?.tab);
  const group = location?.group;
  useEffect(() => {
    if (group && loans !== undefined) return warm(group, session, loans, currentTab() ?? "");
  }, [group, loans, session, warm]);
  if (!location?.group) return null;
  const slug = location.group;
  const roster = nativeRoster(location);
  const scope = JSON.stringify([session.user.id, session.sessionId, slug]);
  const reports = nativeReportSlug(location);
  const portfolio = nativePortfolioSlug(location);
  const main = cash.visible || !!reports || !!portfolio;
  return (
    <View key={scope} style={main || nativeSettings(location) || roster ? { flex: 1 } : { display: "none" }}>
      <GroupTab cash>
        {cash.visible && (
          <NativeCash key={inboxCash} initialMovements={!!inboxCash} session={session} slug={slug} search={cash.search}
            onTools={period => navigate(cashToolsPath(slug, period))}
            returnTo={cash.returnTo} remember={cash.remember} onSessionEnd={end} />
        )}
      </GroupTab>
      <GroupTab>
        {nativeSettings(location) && <NativeSettings route={location.path} session={session} slug={slug} navigate={navigate} end={end} />}
      </GroupTab>
      <GroupTab>
        {roster && <NativeRoster key={location.path} session={session} target={roster} navigate={navigate} end={end} />}
      </GroupTab>
      <GroupTab warm>
        {reports && <NativeReports session={session} slug={slug} navigate={navigate} end={end} />}
      </GroupTab>
      <GroupTab warm>
        {portfolio && <NativePortfolio key={location.path} session={session} slug={slug} review={location.review} end={end} />}
      </GroupTab>
    </View>
  );
}
