import { paymentBreakdown } from './payment-breakdown';

const fee = {
  member: 'Vera - Ana',
  period: '2027-01',
  type: 'fee',
  amount: 20,
  charge: 20,
  fine: 0,
};

it('mantiene un pago mixto en su periodo y separa el abono de la multa incluida', () => {
  const lines = paymentBreakdown(
    [
      fee,
      { ...fee, type: 'adminFee', amount: 0.5, charge: 0.5 },
      { ...fee, type: 'loan_capital', amount: 33.33, charge: 33.33 },
      { ...fee, type: 'loan_interest', amount: 5, charge: 5, fine: 0.71 },
    ],
    '58.83',
  );
  expect(lines.map((l) => [l.label, l.amount])).toEqual([
    ['Cuota', 20],
    ['Administración', 0.5],
    ['Capital', 33.33],
    ['Interés', 4.29],
    ['Multa', 0.71],
  ]);
  expect(lines[3]).toMatchObject({ partial: true, period: '2027-01' });
});

it('distingue socios, multa independiente y sobrante sin atribuirlo a un cargo', () => {
  const lines = paymentBreakdown(
    [
      fee,
      {
        ...fee,
        member: 'Vera - Luz',
        type: 'fine',
        amount: 1,
        charge: 1,
        fine: 1,
      },
    ],
    '21.01',
  );
  expect(lines).toMatchObject([
    { member: fee.member, amount: 20 },
    { member: 'Vera - Luz', label: 'Multa', amount: 1 },
    { label: 'Sin asignar', amount: 0.01 },
  ]);
});
