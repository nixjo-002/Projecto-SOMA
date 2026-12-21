import type { EventItem } from "./activity";
import type { Group } from "../api";
import type { MemberGroupView } from "./types";

export type PanelCard = Pick<MemberGroupView, "today" | "savings" | "january"> & {
  due: Pick<MemberGroupView["due"], "overdueTotal" | "next">;
  closeout: Pick<NonNullable<MemberGroupView["closeout"]>, "entitlement" | "paid" | "remaining"> | null;
  loans: { remaining: number }[];
};
export type PanelGroup = Group & { card?: PanelCard; activity?: EventItem[] };
export type Summary = { data: PanelCard; savedAt: number | null };
export type Summaries = Record<string, Summary | null | undefined>;

export function groupSections(groups: Group[], summaries: Summaries) {
  const open: Group[] = [];
  const closed: Group[] = [];
  for (const group of groups) {
    const section = summaries[group.id]?.data.closeout ? closed : open;
    section.push(group);
  }
  return { open, closed };
}

export function panelGroups(groups: Group[], summaries: Summaries, recent?: string) {
  const view = (group: Group) => summaries[group.id]?.data;
  const { open, closed } = groupSections(groups, summaries);
  const overdue = groups.filter((group) => (view(group)?.due.overdueTotal ?? 0) > 0);
  const upcoming = groups.filter((group) => view(group)?.due.next)
    .sort((a, b) => view(a)!.due.next!.dueDay.localeCompare(view(b)!.due.next!.dueDay));
  const featured = overdue[0] ?? upcoming[0] ?? open[0] ?? closed[0];
  const previous = groups.find((group) => group.id === recent && group !== featured);
  const payments = [...new Set([...overdue, ...upcoming])].filter((group) => group !== featured);
  const loans = groups.filter((group) => view(group)?.loans.some((loan) => loan.remaining > 0));
  return { open, closed, featured, previous, payments, loans };
}

export function managementAccess(group: Group, offline: boolean) {
  if (!group.canManage) return "hidden";
  return offline ? "offline" : "enabled";
}
