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
const ana = '10000000-0000-4000-8000-000000000003';
const beto = '10000000-0000-4000-8000-000000000004';
const dto = {
  imageBase64: Buffer.from('89504e470d0a1a0a', 'hex').toString('base64'),
};
function setup(rows: unknown[]) {
  const ingest = jest
    .fn<Promise<{ deduped: boolean }>, [WhatsappReceiptWebhookDto]>()
    .mockResolvedValue({ deduped: true });
  const query = jest.fn().mockResolvedValue({ rows });
  const findByPhone = jest.fn().mockResolvedValue([
    {
      userId: user.sub,
      groupId: group,
      dependents: [
        { userId: user.sub, firstName: 'Yo' },
        { userId: ana, firstName: 'Ana' },
        { userId: beto, firstName: 'Beto' },
      ],
    },
  ]);
  const controller = new MemberReceiptsController(
    { query } as never,
    { ingest } as never,
    { findByPhone } as never,
  );
  return { controller, ingest, query, findByPhone };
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

it('limita el historial al socio y grupo sin publicar notas internas', async () => {
  const { controller, query } = setup([{}]);
  query.mockResolvedValueOnce({ rows: [{}] }).mockResolvedValueOnce({
    rows: [
      {
        id: 'r',
        status: 'dismissed',
        dismissed_by: 'admin',
        dismissed_reason: 'dato privado',
        personal: 30,
        items: [{ concept: 'fee', amount: 30 }],
        detected: 35,
      },
    ],
  });
  const history = await controller.history(user, group);
  expect(query).toHaveBeenNthCalledWith(2, expect.any(String), [
    'mobile:' + user.sub + ':' + group + ':%',
    user.sub,
    group,
    null,
  ]);
  expect(history[0]).toMatchObject({
    reason: 'manual',
    personal: null,
    items: [],
    detected: 35,
  });
  expect(JSON.stringify(history)).not.toContain('privado');
});
it('filtra el aviso por envío sin abandonar la cuenta ni el grupo', async () => {
  const { controller, query } = setup([]);
  const receipt = '10000000-0000-4000-8000-000000000011';
  query.mockResolvedValueOnce({ rows: [{ slug: 'sol' }] });
  query.mockResolvedValueOnce({ rows: [] });
  expect(await controller.history(user, group, receipt)).toEqual([]);
  expect(query).toHaveBeenNthCalledWith(2, expect.stringContaining('id = $4::uuid'), [
    `mobile:${user.sub}:${group}:%`, user.sub, group, receipt,
  ]);
});

it('no consulta los comprobantes de un grupo ajeno', async () => {
  const { controller, query } = setup([]);
  await expect(controller.history(user, group)).rejects.toThrow(
    'No perteneces',
  );
  expect(query).toHaveBeenCalledTimes(1);
});

it('distingue reenvíos y capturas sin devolver identificadores privados', async () => {
  const { controller, query } = setup([]);
  query.mockResolvedValueOnce({ rows: [{}] }).mockResolvedValueOnce({
    rows: [
      'Reenvío duplicado del comprobante privado',
      'Comprobante duplicado: la transacción ya fue aplicada en el voucher privado',
      'Reemplazado por el reenvío privado',
      'No es un comprobante: captura de una pantalla de SOMA',
      'texto privado',
    ].map((dismissed_reason) => ({
      status: 'dismissed',
      dismissed_by: 'auto',
      dismissed_reason,
    })),
  });
  const history = await controller.history(user, group);
  expect(history.map((h) => h.reason)).toEqual([
    'duplicate',
    'duplicate',
    'replaced',
    'soma_screen',
    'other',
  ]);
  expect(JSON.stringify(history)).not.toContain('privado');
});

it('solo muestra sobrantes positivos de comprobantes aplicados', async () => {
  const { controller, query } = setup([]);
  query.mockResolvedValueOnce({ rows: [{}] }).mockResolvedValueOnce({
    rows: [
      { status: 'review', unassigned: 17 },
      { status: 'applied', unassigned: -1 },
      { status: 'applied', unassigned: 17, personal: 25, detected: 42 },
    ],
  });
  const history = await controller.history(user, group);
  expect(history.map((h) => h.unassigned)).toEqual([null, null, 17]);
  expect(history[2]).toMatchObject({ detected: 42, personal: 25 });
});

it('«¿Por quién pagas?» agrega a la familia elegida al texto, como en WhatsApp', async () => {
  const { controller, ingest, findByPhone } = setup([
    { telefono: '0900000001', whatsapp_verified: true, slug: 'caja' },
  ]);
  await controller.send(user, group, { ...dto, forUserIds: [beto, ana, beto] });
  expect(findByPhone).toHaveBeenCalledWith('0900000001', undefined, { userId: user.sub, groupId: group });
  expect(ingest.mock.calls[0][0].caption).toBe('#grupo:caja\nMi parte y pago de Beto, Ana');
});

it('no acepta personas que no son de su familia en el grupo', async () => {
  const { controller, ingest } = setup([
    { telefono: '0900000001', whatsapp_verified: true, slug: 'caja' },
  ]);
  await expect(
    controller.send(user, group, { ...dto, forUserIds: ['10000000-0000-4000-8000-000000000009'] }),
  ).rejects.toThrow('familia');
  await expect(controller.send(user, group, { ...dto, forUserIds: [user.sub] })).rejects.toThrow();
  expect(ingest).not.toHaveBeenCalled();
});

it('lista a quién puede pagar, con nombre completo y sin incluirse', async () => {
  const { controller, query } = setup([
    { telefono: '0900000001', whatsapp_verified: true, slug: 'caja' },
  ]);
  query.mockResolvedValueOnce({ rows: [{ telefono: '0900000001', whatsapp_verified: true, slug: 'caja' }] }).mockResolvedValueOnce({
    rows: [
      { id: beto, name: 'Ruiz Vera - Beto' },
      { id: ana, name: 'Pérez Mora - Ana Lucía' },
    ],
  });
  expect(await controller.people(user, group)).toEqual([
    { id: ana, name: 'Pérez Mora - Ana Lucía' },
    { id: beto, name: 'Ruiz Vera - Beto' },
  ]);
});

it('mantiene la consulta en ciclos aprobados y detiene el envío antes de la ingesta', async () => {
  const member = { telefono: '0900000001', whatsapp_verified: true, slug: 'caja', frozen: true };
  const { controller, ingest, query } = setup([member]);
  query.mockResolvedValueOnce({ rows: [member] }).mockResolvedValueOnce({ rows: [] });
  await expect(controller.history(user, group)).resolves.toEqual([]);
  await expect(controller.send(user, group, dto)).rejects.toThrow('ciclo ya está cerrado');
  expect(ingest).not.toHaveBeenCalled();
});
