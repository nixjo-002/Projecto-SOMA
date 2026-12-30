import { PersonalManagementService } from './personal-management.service';
import type { DatabaseService } from '../database.service';
import type { ChargesReportsService } from '../charges/charges-reports.service';

it('el alta concurrente no sobrescribe el saldo de un perfil ya activo', async () => {
    const query = jest.fn().mockResolvedValueOnce({}).mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rowCount: 0 });
    const client = { query, release: jest.fn() };
    const service = new PersonalManagementService(
        { getClient: () => Promise.resolve(client) } as unknown as DatabaseService, {} as ChargesReportsService,
    );
    await expect(service.createProfile('owner', { openingBalance: 17, openingBalanceDate: '2025-01-01' }))
        .rejects.toThrow('ya está activa');
    expect(query.mock.calls[2][0]).toContain('WHERE NOT personal_profiles.is_active');
    expect(query).toHaveBeenLastCalledWith('ROLLBACK');
    expect(client.release).toHaveBeenCalled();
});
