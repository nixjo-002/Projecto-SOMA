import { Fragment } from "react";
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
  inboxCash?: number;
  location: ReturnType<typeof managementLocation>;
  session: Session;
  cash: ReturnType<typeof useNativeCash>;
  navigate: (path: string) => void;
  end: () => void;
};

export function GroupLists({ inboxCash, location, session, cash, navigate, end }: Props) {
  if (!location?.group) return null;
  const slug = location.group;
  const roster = nativeRoster(location);
  const scope = JSON.stringify([session.user.id, session.sessionId, slug]);
  return (
    <Fragment key={scope}>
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
      <GroupTab>
        {nativeReportSlug(location) && <NativeReports session={session} slug={slug} navigate={navigate} end={end} />}
      </GroupTab>
      <GroupTab>
        {nativePortfolioSlug(location) && <NativePortfolio key={location.path} session={session} slug={slug} review={location.review} end={end} />}
      </GroupTab>
    </Fragment>
  );
}
