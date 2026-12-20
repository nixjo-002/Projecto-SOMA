import scenarios from "./demoScenarios.json";
import type { Books, Forecast, Summary } from "./GroupResults";

// Ejemplo independiente de sesiones, archivos de usuario y servicios financieros.
export const exampleSummary: Summary = {
  year: 2027,
  asOf: "2027-06-30T17:00:00Z",
  books: true,
  missing: 0,
  inflows: 5300,
  inUse: 2000,
  sources: { vouchers: 4800, sales: 500, movements: 0, repayments: 0 },
  months: [600, 720, 810, 960, 1020, 1190, 0, 0, 0, 0, 0, 0].map((amount, i) => ({
    period: "2027-" + String(i + 1).padStart(2, "0"),
    amount,
  })),
  loans: { count: 4, lent: 3200, returned: 1400, pending: 1800, interest: 285, expected: 155 },
  activities: { count: 2, invested: 600, recovered: 400, gain: 100, loss: 0, exposed: 200 },
};
const fee = {
  myFunded: 100,
  myPercent: 10,
  myCapitalReturned: 50,
  myEarned: 10,
  outstanding: 50,
  recoveredPercent: 50,
  recovered: false,
};
const extra = { ...fee, myFunded: 20, myPercent: 2, myCapitalReturned: 10, myEarned: 2, outstanding: 10 };
const fair = {
  myFunded: 40,
  myPercent: 10,
  myCapitalReturned: 40,
  myEarned: 10,
  outstanding: 0,
  recoveredPercent: 100,
  recovered: true,
};
const raffle = {
  myFunded: 10,
  myPercent: 5,
  myCapitalReturned: 0,
  myEarned: 0,
  outstanding: 10,
  recoveredPercent: 0,
  recovered: false,
};
export const exampleBooks: Books = {
  enabled: true,
  inUse: 70,
  earned: 22,
  buckets: {
    fee: { contributed: 120, funded: 100, capitalReturned: 50, earned: 10, lent: 50, free: 80 },
    agasajo: { contributed: 30, funded: 10, capitalReturned: 0, earned: 0, lent: 10, free: 20 },
    extra: { contributed: 50, funded: 60, capitalReturned: 50, earned: 12, lent: 10, free: 52 },
  },
  ventures: [
    {
      ...raffle,
      kind: "activity",
      title: "Rifa de verano",
      principal: 200,
      date: "2027-06-22",
      byBucket: { agasajo: 10 },
      positions: { agasajo: raffle },
    },
    {
      ...fee,
      kind: "loan",
      title: "Préstamo a un socio",
      principal: 1000,
      date: "2027-04-10",
      byBucket: { fee: 100, extra: 20 },
      positions: { fee, extra },
      myFunded: 120,
      myPercent: 12,
      myCapitalReturned: 60,
      myEarned: 12,
      outstanding: 60,
    },
    {
      ...fair,
      kind: "activity",
      title: "Feria solidaria",
      principal: 400,
      date: "2027-03-08",
      byBucket: { extra: 40 },
      positions: { extra: fair },
    },
  ],
};
export const exampleForecast: Forecast = {
  available: true,
  basis: "cycle",
  thresholdPercent: scenarios.threshold,
  attributed: scenarios.base.attributed,
  goal: scenarios.base.goal,
  ownPaid: 12,
  ownPending: 6,
  gap: scenarios.gap,
  payoutIfReach: null,
  payoutIfNot: scenarios.base.payout,
  options: [],
};
