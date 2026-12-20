export type MemberHistory = {
  incomplete: number;
  events: {
    day: string;
    kind: "deposit" | "transferIn" | "transferOut" | "withdrawal" | "funding" | "return";
    bucket: "fee" | "extra" | "agasajo" | "soma";
    amount: number;
    earned?: number;
    operation?: string;
    period?: string;
  }[];
};

export function timeline(events: MemberHistory["events"]) {
  type Event = MemberHistory["events"][number];
  const groups = new Map<string, Event[]>();
  events.forEach((e, i) => {
    const key = e.operation ? JSON.stringify([e.day, e.kind, e.operation]) : String(i);
    const items = groups.get(key) ?? [];
    items.push(e);
    groups.set(key, items);
  });
  return Array.from(groups.values(), (items) => ({
    ...items[0],
    items,
    amount: items.reduce((a, e) => a + Math.round(e.amount * 100), 0) / 100,
    earned: items.reduce((a, e) => a + Math.round((e.earned ?? 0) * 100), 0) / 100,
  }));
}
