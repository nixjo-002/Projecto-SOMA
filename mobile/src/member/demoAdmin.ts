import type { Share, Summary } from "./GroupResults";
import { exampleSummary } from "./demoGroupData";

const ventures: NonNullable<Summary["ventures"]> = [
  {
    id: "raffle",
    kind: "activity",
    title: "Rifa de verano",
    date: "2027-06-22",
    principal: 200,
    capitalReturned: 0,
    earned: 0,
    byBucket: { agasajo: 200 },
  },
  {
    id: "loan4",
    kind: "loan",
    title: "Préstamo a Mora - Alba",
    date: "2027-06-01",
    principal: 700,
    capitalReturned: 0,
    earned: 0,
    byBucket: { fee: 700 },
  },
  {
    id: "loan3",
    kind: "loan",
    title: "Préstamo a Reyes - Luis",
    date: "2027-04-10",
    principal: 1000,
    capitalReturned: 500,
    earned: 100,
    byBucket: { fee: 800, extra: 200 },
  },
  {
    id: "fair",
    kind: "activity",
    title: "Feria solidaria",
    date: "2027-03-08",
    principal: 400,
    capitalReturned: 400,
    earned: 100,
    byBucket: { extra: 400 },
  },
  {
    id: "loan2",
    kind: "loan",
    title: "Préstamo a Vera - Ana",
    date: "2027-02-23",
    principal: 900,
    capitalReturned: 300,
    earned: 65,
    byBucket: { fee: 900 },
  },
  {
    id: "loan1",
    kind: "loan",
    title: "Préstamo a Paz - José",
    date: "2027-01-20",
    principal: 600,
    capitalReturned: 600,
    earned: 120,
    byBucket: { fee: 600 },
  },
];
export const demoAdmin: Summary = {
  ...exampleSummary,
  ventures,
  audit: {
    physical: 1420,
    management: 120,
    payouts: 80,
    unallocated: 30,
    capitalDifference: 0,
    cash: {
      cash: 1350,
      totalCollected: 4650,
      totalLent: 3200,
      totalInvested: 600,
      movementsNet: 0,
      closeoutPayouts: 0,
      withdrawalsDelivered: 0,
      externalSales: 500,
      adminFeeAdvances: 0,
      somaFines: 0,
    },
  },
};
const personal: Record<string, Record<string, number>> = {
  raffle: { agasajo: 10 },
  loan3: { fee: 100, extra: 20 },
  fair: { extra: 40 },
};
const labels: Record<string, string> = { fee: "Cuotas", agasajo: "Agasajo", extra: "Ahorro extra" };
export const demoShares: Record<string, Share[]> = {};
for (const v of ventures) {
  demoShares[v.id] = Object.entries(v.byBucket).flatMap(([key, amount]) => {
    const own = personal[v.id]?.[key] ?? 0;
    return [own, amount - own]
      .map((funded, i) => ({
        name: i === 0 ? "Luna - Sofía" : "Otros socios",
        bucketLabel: labels[key],
        funded,
        percent: (funded * 100) / v.principal,
        capitalReturned: (funded * v.capitalReturned) / v.principal,
        earned: (funded * v.earned) / v.principal,
      }))
      .filter((r) => r.funded > 0);
  });
}
