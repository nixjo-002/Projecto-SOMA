import { useState } from "react";
import { GhostButton, Sheet } from "./finance/kit";
import { PaymentDue, ReceiptList } from "./PaymentDetails";
import { Card } from "./ui";
import { brand } from "../brand";
import type { Receipt } from "./receiptStatus";

const history: Receipt[] = [
  {
    id: "1",
    received_at: "2027-06-30T15:18:00Z",
    status: "applied",
    detected: 25,
    personal: 25,
    items: [
      { concept: "fee", amount: 20, fine: 0 },
      { concept: "agasajo", amount: 5, fine: 0 },
    ],
  },
  { id: "2", received_at: "2027-06-28T15:18:00Z", status: "review", detected: 35 },
  { id: "3", received_at: "2027-06-12T12:18:00Z", status: "dismissed", reason: "duplicate", detected: 42 },
  {
    id: "4",
    received_at: "2027-06-11T17:08:00Z",
    status: "applied",
    detected: 42,
    personal: 25,
    unassigned: 17,
    items: [{ concept: "loan_capital", amount: 25, fine: 0 }],
  },
  { id: "5", received_at: "2027-06-10T15:18:00Z", status: "dismissed", reason: "soma_screen" },
];

export function DemoPayments() {
  const [open, set] = useState(false);
  return (
    <>
      <GhostButton label="Ver pagos de ejemplo" onPress={() => set(true)} />
      {open && (
        <Sheet
          visible
          fullHeight
          title="Pagos"
          subtitle="Los Cedros · Datos ficticios"
          onClose={() => set(false)}
        >
          <PaymentDue
            today="2027-06-30"
            due={{
              overdue: false,
              dueDay: "2027-07-10",
              total: 25,
              composition: [
                { key: "fee", label: "Cuotas", amount: 20, color: brand.forest },
                { key: "agasajo", label: "Agasajo", amount: 5, color: brand.gold },
              ],
            }}
          />
          <Card>
            <ReceiptList history={history} />
          </Card>
        </Sheet>
      )}
    </>
  );
}
