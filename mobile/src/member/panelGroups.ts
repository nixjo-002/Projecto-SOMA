import type { EventItem } from "./activity";
import type { Group } from "../api";
import type { MemberGroupView, ChargeLine } from "./types";

export type PanelCard = Pick<MemberGroupView, "today" | "savings" | "january"> & {
  due: Pick<MemberGroupView["due"], "overdueTotal" | "next"> & { overdueSince?: string | null; overdueFines?: number; fineLines?: ChargeLine[]; nextParts?: import("./types").CompositionPart[]; overdueParts?: import("./types").CompositionPart[] };
  closeout: Pick<NonNullable<MemberGroupView["closeout"]>, "entitlement" | "paid" | "remaining"> | null;
  loans: { remaining: number }[];
};
export type PanelGroup = Group & { account?: { id: string; label: string }; notify?: boolean; card?: PanelCard; activity?: EventItem[] };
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

export function compareDue(a: Group, b: Group, first?: string | null, second?: string | null) {
  return (first || "9999-12-31").localeCompare(second || "9999-12-31") || a.id.localeCompare(b.id);
}

export function panelGroups(groups: Group[], summaries: Summaries, recent?: string) {
  const view = (group: Group) => summaries[group.id]?.data;
  const { open, closed } = groupSections(groups, summaries);
  const overdue = groups.filter((group) => (view(group)?.due.overdueTotal ?? 0) > 0)
    .sort((a, b) => compareDue(a, b, view(a)?.due.overdueSince, view(b)?.due.overdueSince));
  const upcoming = groups.filter((group) => view(group)?.due.next)
    .sort((a, b) => compareDue(a, b, view(a)?.due.next?.dueDay, view(b)?.due.next?.dueDay));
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

// Compartir desde Android solo ofrece grupos cuyo estado se pudo verificar.
export function receiptGroups(groups: PanelGroup[], summaries: Summaries) {
  return groups.filter(group => {
    const card = summaries[group.id]?.data ?? group.card;
    return !group.account && card?.closeout === null;
  });
}
