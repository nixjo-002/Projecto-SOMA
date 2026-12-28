import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { DatabaseService } from '../src/database.service';
import { BusinessesService } from '../src/businesses/businesses.service';
import { OrdersService, agenda } from '../src/businesses/orders.service';
const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;
describeDb('Agenda con PostgreSQL', () => {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = { getPool: () => pool } as DatabaseService;
  const orders = new OrdersService(db);
  const shop = new BusinessesService(db);
  const owners = [randomUUID(), randomUUID()];
  const [a, b] = owners;
  afterAll(async () => {
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [owners]);
    await pool.end();
  });
  it('reserva una sola vez, mantiene el saldo y libera la franja al cancelar', async () => {
    for (const id of owners) {
      await pool.query(
        "INSERT INTO users(id,first_name,second_name,cedula,email,password) VALUES ($1,'Taller','Demo',$2,$3,'!')",
        [
          id,
          String(Math.floor(Math.random() * 9e9) + 1e9),
          id + '@example.invalid',
        ],
      );
      await shop.create(id, 'Casa Miel');
    }
    const summary = await shop.summary(a);
    if (!summary) throw new Error('Falta el negocio de prueba de pedidos.');
    const { id } = summary;
    const customer = await orders.customer(a, { name: 'Luna', phone: '' });
    const foreign = await orders.customer(b, { name: 'Luna', phone: '' });
    const product = await shop.product(a, {
      name: 'Torta',
      portions: 1,
      price: 1800,
      packaging: 0,
    });
    const { rows } = await pool.query<{ id: string }>(
      'INSERT INTO business_quotes(business_id,product,snapshot) SELECT $1,$2,$3::jsonb FROM generate_series(1,2) RETURNING id',
      [
        id,
        product.id,
        JSON.stringify({
          minutes: 70,
          batches: 1,
          recipe: {
            ingredients: [
              {
                id: 'choc',
                name: 'Cacao',
                supplier: 'Tienda',
                quantity: 300,
                unit: 'g',
                size: 1000,
                cents: 800,
              },
            ],
          },
          sale: 1800,
          quantity: 1,
          product: { name: 'Torta' },
        }),
      ],
    );
    const inputs = rows.map((r) => ({
      quote: r.id,
      delivery: '2090-01-01T12:00',
      buffer: 10,
      customer: customer.id,
      notes: '',
    }));
    await expect(
      orders.order(a, { ...inputs[0], customer: foreign.id }),
    ).rejects.toThrow('Cliente');
    const race = await Promise.allSettled(
      inputs.map((input) => orders.order(a, input)),
    );
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const index = race.findIndex((r) => r.status === 'fulfilled');
    const first = inputs[index],
      second = inputs[1 - index];
    await expect(orders.order(a, first)).rejects.toThrow('ya tiene');
    await expect(orders.order(a, second)).rejects.toThrow('producción');
    expect((await agenda(db, id)).purchases['2090-01-01']).toMatchObject({
      count: 1,
      total: 800,
    });
    const entry = {
      quote: first.quote,
      sequence: 1,
      cents: 600,
      method: 'cash' as const,
    };
    await expect(orders.collection(b, entry)).rejects.toThrow('Pedido');
    const agreement = {
      id: first.quote,
      grouped: false,
      balance: 1800,
      previous: '',
      day: '2090-02-01',
    };
    await expect(orders.setPaymentDue(b, agreement)).rejects.toThrow();
    for (const day of ['2090-02-30', '2001-01-01'])
      await expect(
        orders.setPaymentDue(a, { ...agreement, day }),
      ).rejects.toThrow('fecha válida');
    await orders.setPaymentDue(a, agreement);
    await orders.setPaymentDue(a, agreement);
    const twice = await Promise.all([
      orders.collection(a, entry),
      orders.collection(a, entry),
    ]);
    expect(twice.filter((e) => e.repeated)).toHaveLength(1);
    expect((await agenda(db, id)).orders[0]).toMatchObject({
      starts: '2090-01-01T10:40',
      sale: 1800,
      entries: [{ cents: 600 }],
      paymentDue: agreement.day,
    });
    const clear = { ...agreement, day: '', previous: agreement.day };
    await expect(orders.setPaymentDue(a, clear)).rejects.toThrow('saldo');
    await expect(
      orders.setPaymentDue(a, { ...clear, balance: 1200, previous: '' }),
    ).rejects.toThrow('fecha cambió');
    await orders.setPaymentDue(a, { ...clear, balance: 1200 });
    expect((await agenda(db, id)).orders[0].paymentDue).toBeNull();
    await expect(
      orders.collection(a, { ...entry, cents: 900 }),
    ).rejects.toThrow('cambió');
    await expect(
      orders.collection(a, { ...entry, cents: 1201, sequence: 2 }),
    ).rejects.toThrow('saldo');
    await expect(
      orders.collection(a, { ...entry, cents: -601, sequence: 2 }),
    ).rejects.toThrow('saldo');
    const cancel = { quote: first.quote, status: 'cancelled' as const };
    await expect(orders.status(a, cancel)).rejects.toThrow('devolución');
    const adjustment = { ...entry, cents: -600, sequence: 2, correction: true };
    await expect(
      orders.collection(a, { ...adjustment, method: 'transfer' }),
    ).rejects.toThrow('medio de pago');
    await orders.collection(a, adjustment);
    await expect(orders.collection(a, adjustment)).resolves.toMatchObject({
      repeated: true,
    });
    await expect(
      orders.collection(a, { ...adjustment, correction: false }),
    ).rejects.toThrow();
    expect((await agenda(db, id)).orders[0].entries[1]).toMatchObject({
      correction: true,
    });
    await expect(orders.status(a, { ...cancel, payments: 1 })).rejects.toThrow(
      'cambió',
    );
    await expect(
      orders.status(a, { ...cancel, previousDelivery: '2090-01-02T12:00' }),
    ).rejects.toThrow('cambió');
    await orders.status(a, {
      ...cancel,
      payments: 2,
      previousStatus: 'confirmed',
      previousDelivery: first.delivery,
    });
    await expect(
      orders.collection(a, { ...entry, sequence: 3 }),
    ).rejects.toThrow('cambió');
    await orders.order(a, second);
    const move = {
      quote: second.quote,
      previous: second.delivery,
      previousBuffer: 10,
      delivery: '2090-01-02T10:30',
      buffer: 15,
    };
    await orders.move(a, move);
    await expect(orders.move(a, move)).rejects.toThrow('cambió');
    await expect(
      orders.status(a, { quote: second.quote, status: 'preparing' }),
    ).rejects.toThrow('inventario');
    // Pedido antiguo que ya estaba en preparación al aplicar la migración.
    await pool.query(
      "UPDATE business_orders SET status='preparing' WHERE business_id=$1 AND quote=$2",
      [id, second.quote],
    );
    for (const status of ['ready', 'delivered'] as const)
      await orders.status(a, { quote: second.quote, status });
    await orders.collection(a, { ...entry, quote: second.quote, cents: 1800 });
    expect((await agenda(db, id)).orders[1]).toMatchObject({
      status: 'delivered',
      entries: [{ cents: 1800 }],
    });
  });
});
