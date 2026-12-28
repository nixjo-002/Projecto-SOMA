import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { DatabaseService } from '../src/database.service';
import { BusinessesService } from '../src/businesses/businesses.service';
import { InventoryService } from '../src/businesses/inventory.service';
import { cashBook, recordCash } from '../src/businesses/cash';
const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
suite('Factura de proveedor', () => {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = { getPool: () => pool } as DatabaseService;
  const shop = new BusinessesService(db),
    stock = new InventoryService(db);
  const owner = randomUUID();
  afterAll(async () => {
    await pool.query('DELETE FROM users WHERE id=$1', [owner]);
    await pool.end();
  });
  it('revierte líneas inválidas, rechaza reintentos y registra una sola deuda', async () => {
    await pool.query(
      "INSERT INTO users(id,first_name,second_name,cedula,email,password) VALUES ($1,'Taller','Demo',$2,$3,'!')",
      [
        owner,
        String(Math.floor(Math.random() * 9e9) + 1e9),
        owner + '@example.invalid',
      ],
    );
    await shop.create(owner, 'Taller');
    const { id } = (await shop.summary(owner))!;
    const flour = await shop.offer(owner, {
      name: 'Harina',
      supplier: 'Molino',
      size: 500,
      unit: 'g',
      cents: 100,
    });
    const line = {
      name: 'Harina',
      code: '001',
      description: 'HAR TRIG',
      size: 1000,
      unit: 'g',
      packs: 2,
      cents: 501,
      remember: true,
      offer: flour.id,
    };
    const sugar = {
      ...line,
      name: 'Azúcar',
      size: 10,
      unit: 'u',
      code: '002',
      description: 'AZ BL',
      packs: 1,
      cents: 200,
      offer: undefined,
    };
    const d = {
      ruc: '1790000000001',
      number: '001-002-000000001',
      supplier: 'Tienda',
      version: 0,
      issued: '2025-01-02',
      purchased: '2025-01-03',
      cents: 701,
      paid: 301,
      due: '2025-02-01',
      lines: [line, sugar],
    };
    await expect(
      stock.invoice(owner, {
        ...d,
        lines: [line, { ...sugar, offer: randomUUID() }],
      }),
    ).rejects.toThrow('ingrediente');
    expect(await shop.dashboard(owner)).toMatchObject({
      stock: { version: 0, lots: [], invoiceAliases: [] },
    });
    expect(
      (
        await pool.query(
          'select count(*) from business_offers where business_id=$1',
          [id],
        )
      ).rows[0],
    ).toEqual({ count: '1' });
    await expect(
      stock.invoice(owner, { ...d, due: '2024-12-01' }),
    ).rejects.toThrow('vencimiento');
    const result = await Promise.allSettled([
      stock.invoice(owner, d),
      stock.invoice(owner, d),
    ]);
    expect(result.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const saved = result.find((r) => r.status === 'fulfilled');
    const [{ id: sugarId }] = (
      await pool.query<{ id: string }>(
        "SELECT id FROM business_offers WHERE business_id=$1 AND name='Azúcar'",
        [id],
      )
    ).rows;
    expect(saved).toMatchObject({
      value: { received: [{ offer: sugarId, units: 10, cents: 200 }] },
    });
    await expect(stock.invoice(owner, { ...d, version: 2 })).rejects.toThrow(
      'ya está',
    );
    expect(await shop.dashboard(owner)).toMatchObject({
      stock: {
        version: 2,
        lots: expect.arrayContaining([
          expect.objectContaining({ offer: flour.id, remaining: 200000 }),
        ]) as unknown,
        invoiceAliases: expect.any(Array) as unknown,
      },
    });
    expect(await cashBook(pool, id)).toMatchObject({
      balance: -301,
      paidPurchases: [
        { day: d.purchased, invoice: d.number, supplier: 'Tienda', cents: 86 },
        { day: d.purchased, invoice: d.number, supplier: 'Tienda', cents: 215 },
      ],
      bills: [{ remaining: 400, supplier: 'Tienda', invoice: d.number }],
      days: [{ day: d.purchased, outgoing: 301 }],
    });
    expect(await shop.insights(owner, '2025-01')).toMatchObject({
      purchases: 701,
    });
    expect(
      (
        await pool.query(
          'select offer from business_invoice_aliases where business_id=$1 and code=$2',
          [id, '001'],
        )
      ).rows,
    ).toEqual([{ offer: flour.id }]);
    await recordCash(db, owner, {
      sequence: 2,
      kind: 'payment',
      bill: 1,
      label: d.number + ' Tienda',
      cents: 150,
    });
    expect(await cashBook(pool, id)).toMatchObject({
      balance: -451,
      bills: [{ remaining: 250 }],
    });
    await recordCash(db, owner, {
      sequence: 3,
      kind: 'close',
      label: '2025-01',
      cents: 0,
    });
    await expect(
      stock.invoice(owner, { ...d, number: '001-002-000000002', version: 2 }),
    ).rejects.toThrow('cerrado');

    if (saved?.status !== 'fulfilled')
      throw new Error('Falta la factura confirmada');
    const [received] = saved.value.received;
    const product = await shop.product(owner, {
      name: 'Azúcar individual',
      price: 50,
      packaging: 5,
      portions: 1,
      stockOffer: received.offer,
    });
    const sale = await stock.counterCart(owner, {
      items: [{ product: product.id, source: 'stock', quantity: 3, price: 50 }],
      confirm: true,
      expectedCost: 75,
      method: 'cash',
      version: saved.value.version,
    });
    expect(sale).toMatchObject({
      sale: 150,
      profit: 75,
      items: [{ remaining: 7 }],
    });
    expect(await cashBook(pool, id)).toMatchObject({
      balance: -301,
      paidPurchases: [
        { day: d.purchased, invoice: d.number, supplier: 'Tienda', cents: 86 },
        { day: d.purchased, invoice: d.number, supplier: 'Tienda', cents: 215 },
      ],
      bills: [{ remaining: 250 }],
    });
  });
});
