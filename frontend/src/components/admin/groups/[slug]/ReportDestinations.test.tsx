// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ReportDestinations, type Destinations } from './ReportDestinations';

const coverage = [{ type: 'adminFee', period: '2027-01', billed: '18.50', paid: '1' }];
const data: Destinations = {
  toFund: true,
  fines: [
    { concept:'loan_interest', member:'Luna - Ana', day:'2027-01-15', via:'payment', amount:'125.75' },
    { concept:'fine', member:'Vera - Luz', day:'2027-02-10', via:'savings', amount:'95.07' },
  ],
  administration: {
    automatic:true, since:'2027-01', recipient:'Vera - Juan',
    receipts:[{period:'2027-01', day:'2026-12-28', amount:'1', via:'payment'}],
    unsettled:[{period:'2027-01', total:'18.50', paid:'1', cut:'2027-01-16'}], payouts:[],
  },
};

it('explica el pago de diciembre aplicado a enero sin presentarlo como salida', () => {
  render(<ReportDestinations coverage={coverage} data={data} period="2027-01"/>);
  fireEvent.click(screen.getByText('Administración'));
  expect(screen.getByText('Pendiente de socios').parentElement).toHaveTextContent('$17.50');
  expect(screen.getByText('Transferido a administración').parentElement).toHaveTextContent('$0.00');
  expect(screen.getByText(/Corte previsto/)).toHaveTextContent('16');
  fireEvent.click(screen.getByText(/Fechas de cobro/));
  expect(screen.getByText(/28.*2026.*enero.*2027/)).toBeVisible();
  expect(screen.queryByText('Vera - Luz')).toBeNull();
});

it('suma multas de pagos y ahorro por fecha, incluso si se quedan en el grupo', () => {
  render(<ReportDestinations coverage={[]} data={{...data,toFund:false}} period="2027"/>);
  fireEvent.click(screen.getByText('Multas cobradas'));
  expect(screen.getByText('Con ahorro').parentElement).toHaveTextContent('$95.07');
  expect(screen.getAllByText('$220.82')).toHaveLength(2);
  expect(screen.getByText('Luna - Ana')).toBeVisible();
  expect(screen.queryByText(/Fondo SOMA/)).toBeNull();
});

it('separa anticipos recuperados y pendientes y avisa si no coincide el ingreso', () => {
  const payouts = [{period:'2027-01',day:'2027-01-16',total:'18.50',paid:'1',recipient:'Vera - Juan',
    savings:'4',fund:'13.5',outstanding:'12.50',matched:false}];
  render(<ReportDestinations coverage={[{...coverage[0],paid:'6'}]} data={{...data,administration:{
    ...data.administration!,unsettled:[],payouts,
  }}} period="2027"/>);
  fireEvent.click(screen.getByText('Administración'));
  expect(screen.getByText(/Revisar el ingreso/)).toBeVisible();
  expect(screen.getByText('Recuperado desde el corte').parentElement).toHaveTextContent('$5.00');
  expect(screen.getByText('Por recuperar').parentElement).toHaveTextContent('$12.50');
});
