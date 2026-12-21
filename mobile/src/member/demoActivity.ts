import type { PanelGroup } from "./panelGroups";
export const demoActivity: PanelGroup[] = [
  {
    id: "cedros",
    name: "Ahorro Los Cedros",
    slug: "los-cedros",
    cycleYear: 2027,
    memberCount: 24,
    activity: [
      { id: "r1", kind: "receipt_registered", at: "2027-06-30T15:18:00Z" },
      { id: "r2", kind: "receipt_review", at: "2027-06-28T15:18:00Z" },
    ],
  },
  {
    id: "andes",
    name: "Caja Los Andes",
    slug: "los-andes",
    cycleYear: 2027,
    memberCount: 12,
    card: {
      today: "2027-06-30",
      savings: { saved: 100, target: 300, pct: 33, fee: 20, agasajo: 5 },
      due: { overdueTotal: 0, next: { dueDay: "2027-07-01", total: 40, count: 2 } },
      loans: [],
      closeout: null,
    },
    activity: [{ id: "l1", kind: "loan_approved", at: "2027-06-29T15:18:00Z" }],
  },
];
