export type Schedule = {
  enabled: boolean;
  dry_run: boolean;
  payment_days: number[];
  fine_notice_enabled: boolean;
  fine_notice_interval_days: number;
};
export function reminderDays(year: number, month: number, draft: Schedule) {
  const last = new Date(year, month + 1, 0).getDate();
  const fixed = draft.payment_days.filter((d) => d <= last);
  const fines: number[] = [];
  let anchor = 0;
  for (let d = 1; d <= last; d++) {
    if (fixed.includes(d)) anchor = d;
    else if (anchor && draft.fine_notice_enabled && (d - anchor - 1) % draft.fine_notice_interval_days === 0)
      fines.push(d);
  }
  return { fixed, fines };
}
