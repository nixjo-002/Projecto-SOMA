import type { WhatsappReceiptWebhookDto } from './dto/whatsapp-receipt-webhook.dto';
import {
  MemberReceiptsController,
  receiptMime,
} from './member-receipts.controller';
import { bodyLimitFor } from '../common/body-limits';

const user = {
  sub: '10000000-0000-4000-8000-000000000001',
  role: 'user' as const,
};
const group = '10000000-0000-4000-8000-000000000002';
const dto = {
  imageBase64: Buffer.from('89504e470d0a1a0a', 'hex').toString('base64'),
};
function setup(rows: unknown[]) {
  const ingest = jest
    .fn<Promise<{ deduped: boolean }>, [WhatsappReceiptWebhookDto]>()
    .mockResolvedValue({ deduped: true });
  const query = jest.fn().mockResolvedValue({ rows });
  const controller = new MemberReceiptsController(
    { query } as never,
    { ingest } as never,
  );
  return { controller, ingest, query };
}
it('limita por ruta y rechaza formatos desconocidos', () => {
  expect(bodyLimitFor('POST', '/member-receipts/' + group)).toBe('8mb');
  expect(() => receiptMime(Buffer.from('texto'))).toThrow();
  expect(() => receiptMime(Buffer.alloc(5242881))).toThrow();
});
it('rechaza a quien no pertenece al grupo o no tiene teléfono verificado', async () => {
  for (const rows of [
    [],
    [{ telefono: '0900000001', whatsapp_verified: false }],
  ]) {
    const { controller, ingest } = setup(rows);
    await expect(controller.send(user, group, dto)).rejects.toThrow();
    expect(ingest).not.toHaveBeenCalled();
  }
});
it('conserva cuenta, grupo y deduplicación del canal de ingreso', async () => {
  const { controller, ingest } = setup([
    { telefono: '0900000001', whatsapp_verified: true, slug: 'caja' },
  ]);
  expect(await controller.send(user, group, dto)).toEqual({ duplicate: true });
  const payload = ingest.mock.calls[0][0];
  expect(payload.messageId.startsWith(`mobile:${user.sub}:${group}:`)).toBe(
    true,
  );
  expect(payload.messageId.length).toBeLessThanOrEqual(100);
  expect(payload.phone).toBe('593900000001');
  expect(payload.caption).toBe('#grupo:caja');
});
