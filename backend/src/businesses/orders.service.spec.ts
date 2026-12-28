import { canChange, timeSlot } from './orders.service';
const dto = { quote: 'x', delivery: '2030-01-01T01:00', buffer: 20 };
describe('Agenda del negocio', () => {
  it('cruza medianoche en Ecuador y separa la anticipación del tiempo de producción', () => {
    const slot = timeSlot(dto, 70, 0);
    expect(slot.starts.toISOString()).toBe('2030-01-01T04:30:00.000Z');
    expect(slot.finishes.toISOString()).toBe('2030-01-01T05:40:00.000Z');
  });
  it('rechaza fechas imposibles y plazos insuficientes', () => {
    expect(() =>
      timeSlot({ ...dto, delivery: '2030-02-30T12:00' }, 10, 0),
    ).toThrow('fecha');
    expect(() => timeSlot(dto, 70, Date.parse('2030-01-01T04:31:00Z'))).toThrow(
      'tiempo',
    );
  });
  it('separa entrega de cobro y exige devolver antes de cancelar', () => {
    expect(canChange('ready', 'delivered', 0)).toBe(true);
    expect(canChange('confirmed', 'delivered', 0)).toBe(false);
    expect(canChange('delivered', 'cancelled', 0)).toBe(false);
    expect(canChange('ready', 'cancelled', 100)).toBe(false);
    expect(canChange('ready', 'cancelled', 0)).toBe(true);
  });
});
