import type { CashView } from "./types";

export function cashStatus(t: CashView["totals"]) {
  if (t.members === 0) return "empty";
  if (t.overdueMembers > 0 || t.overdueTotal > 0) return "overdue";
  return t.clearMembers === t.members && t.openTotal === 0 ? "clear" : "current";
}
