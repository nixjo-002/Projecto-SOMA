import type { Session } from "../api";
import { groupPath, type nativePaymentTarget } from "../management";
import { ManualPayment } from "./ManualPayment";

export function DirectPayment({
  target,
  session,
  navigate,
  end,
}: {
  target: NonNullable<ReturnType<typeof nativePaymentTarget>>;
  session: Session;
  navigate: (path: string) => void;
  end: () => void;
}) {
  const close = () => navigate(groupPath(target.slug, "pagos"));
  return (
    <ManualPayment
      session={session}
      slug={target.slug}
      member={target.member}
      initial={target.initial}
      onClose={close}
      onSessionEnd={end}
      onSavingsDone={close}
      onDone={close}
    />
  );
}
