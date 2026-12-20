import type { Books, Summary } from "./GroupResults";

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

type History = import("./moneyTimeline").MemberHistory;
const events: History["events"] = [];
for (const month of [1,2,3,4,5,6]) {
  const period = "2027-0"+month;
  events.push(
    {day: (month===5?"2027-04":period)+"-02", period, kind:"deposit",bucket:"fee",amount:20},
    {day:period+"-02",period,kind:"deposit",bucket:"agasajo",amount:5}
  );
}
const loan="Préstamo · 2";
events.push(
  {day:"2027-01-02",kind:"deposit",bucket:"extra",amount:50},
  {day:"2027-03-08",kind:"funding",bucket:"extra",amount:40,operation:"Feria solidaria · 1"},
  {day:"2027-03-28",kind:"return",bucket:"extra",amount:40,earned:10,operation:"Feria solidaria · 1"},
  {day:"2027-04-10",kind:"funding",bucket:"extra",amount:20,operation:loan},
  {day:"2027-04-10",kind:"funding",bucket:"fee",amount:100,operation:loan},
  {day:"2027-06-22",kind:"funding",bucket:"agasajo",amount:10,operation:"Rifa de verano · 3"}
);
for (const day of ["2027-05-10","2027-06-10"]) events.push(
  {day,kind:"return",bucket:"fee",amount:25,earned:5,operation:loan},
  {day,kind:"return",bucket:"extra",amount:5,earned:1,operation:loan}
);
export const exampleHistory: History = {incomplete:0,events:events.sort((a,b)=>b.day.localeCompare(a.day))};
