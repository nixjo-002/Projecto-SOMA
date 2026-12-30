import { TimeService } from './time.service';
import type { DatabaseService } from '../database.service';

function clock() {
    const query = jest.fn<Promise<{ rows: never[] }>, [string, string[]]>().mockResolvedValue({ rows: [] });
    return { query, service: new TimeService({ query } as unknown as DatabaseService) };
}

const day = '2027-02-01T05:00:00.000Z';
afterEach(() => { jest.useRealTimers(); });

it('persiste el desfase, sigue avanzando y permite volver a la hora real', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2027-01-31T05:00:00Z'));
    const { query, service } = clock();
    await service.setTime(day, 0, false);
    expect(JSON.parse(query.mock.calls[0][1][0])).toEqual({ offset: 86400000, isSimulated: true });
    jest.advanceTimersByTime(60000);
    expect(service.now().toISOString()).toBe('2027-02-01T05:01:00.000Z');
    await expect(service.setTime(null, 0, false)).rejects.toThrow('cambió');
    await service.setTime(null, 86400000, true);
    expect(service.getConfig()).toMatchObject({ isSimulated: false, offset: 0 });
});
it('un fallo de escritura conserva el reloj y libera el bloqueo', async () => {
    const { query, service } = clock();
    query.mockRejectedValueOnce(new Error('db'));
    await expect(service.setTime(day)).rejects.toThrow('db');
    expect(service.getConfig().isSimulated).toBe(false);
    await service.setTime(day);
    expect(service.getConfig().isSimulated).toBe(true);
});
it('impide dos cambios concurrentes y rechaza fechas vacías', async () => {
    const { service } = clock();
    const pending = service.setTime(day);
    await expect(service.setTime(null)).rejects.toThrow('cambió');
    await pending;
    await expect(service.setTime('')).rejects.toThrow('inválida');
    expect(service.getConfig().isSimulated).toBe(true);
});
