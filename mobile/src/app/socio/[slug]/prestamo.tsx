import { router } from "expo-router";
import { NoticeDetail } from "../../../member/NoticeDetail";
import { useContext, useState } from "react";
import { LoanRequests } from "../../../member/LoanRequests";
import { GroupResults } from "../../../member/GroupResults";
import { LoanPanel } from "../../../member/LoanPanel";
import { GroupAccount, useMemberGroup } from "../../../member/useMemberGroup";
import { Empty, Screen } from "../../../member/ui";
import { ErrorBanner, OfflineBanner, Loading } from "../../../member/parts";
import { GhostButton } from "../../../member/finance/kit";

export default function MemberLoans() {
  const { data, savedAt, error, refreshing, refresh } = useMemberGroup();
  const { selected } = useContext(GroupAccount);
  const [details, setDetails] = useState(false);
  const [tick, bump] = useState(0);
  if (!data) return <Loading error={error} onRetry={refresh} />;
  const page = selected && !data.closeout ? "participation" : "projection";
  return (
    <Screen
      key={data.selectedAccount ?? "mine"}
      refreshing={refreshing}
      onRefresh={() => {
        refresh();
        bump((t) => t + 1);
      }}
    >
      <ErrorBanner text={error} />
      <OfflineBanner savedAt={savedAt} />
      {!data.selectedAccount && <NoticeDetail group={data.group.id} area="prestamo" />}
      {!selected && !data.selectedAccount && !data.closeout && (
        <LoanRequests key={data.group.id} data={data} refreshVersion={tick} onResolved={refresh} />
      )}
      {data.loans.length ? (
        <LoanPanel
          data={data}
          account={selected?.label ?? "Mi cuenta"}
          offline={!!savedAt || !!error || refreshing}
        />
      ) : selected || data.closeout ? (
        <Empty pose="rest" title="Sin préstamos" text="Aquí aparecerán los préstamos de esta cuenta." />
      ) : null}
      {!selected && !data.selectedAccount && !data.closeout && data.loans.some(l => l.remaining > 0) && (
        <GhostButton label="Ir a Pagos" onPress={() => router.navigate(`/socio/${data.group.slug}/pagos`)} />
      )}
      <GhostButton
        label={
          details
            ? "Ocultar detalle"
            : page === "projection"
              ? "Ver reparto de intereses"
              : "Ver rendimiento de la cuenta"
        }
        onPress={() => setDetails(!details)}
      />
      {details && <GroupResults data={data} page={page} refresh={tick} onPage={() => setDetails(false)} />}
    </Screen>
  );
}
