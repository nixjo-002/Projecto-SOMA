import { availableMoney } from './personal-goals.service';

it('mantiene el dinero libre cuando la salida real reemplaza la reserva', () => {
  const before = availableMoney(200, 2525, 5030);
  expect(before).toEqual({ totalSaved: 25.25, reservedDebt: 50.30, free: 124.45, shortfall: 0 });
  expect(availableMoney(149.70, 2525, 0).free).toBe(before.free);
  expect(availableMoney(200, 2525, 0).free).toBe(174.75);
  expect(availableMoney(50, 2525, 5030)).toMatchObject({ free: -25.55, shortfall: 25.55 });
});
