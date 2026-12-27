import { ThrottlerModule } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Request, Response, NextFunction } from 'express';
import request from 'supertest';
import { Pool } from 'pg';
import { DatabaseService } from '../src/database.service';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { TeamController } from '../src/businesses/team.controller';
import { TeamService } from '../src/businesses/team.service';
import { businessContext } from '../src/businesses/business-context';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
suite('Acceso del equipo por negocio vía HTTP', () => {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const users = Array.from({ length: 6 }, () => randomUUID());
  const [owner, other, employee, manager, temporary, outsider] = users;
  const a = randomUUID(),
    b = randomUUID(),
    quote = randomUUID();
  const base = '/businesses/workspaces';
  let app: INestApplication;
  let server: Server;
  let service: TeamService;
  const get = (user: string, path = '') =>
    request(server)
      .get(base + path)
      .set('test-user', user);
  const change = (user: string, data: object) =>
    request(server)
      .post(base + '/' + a + '/team')
      .set('test-user', user)
      .send(data);
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 60 }])],
      controllers: [TeamController],
      providers: [
        TeamService,
        RolesGuard,
        { provide: DatabaseService, useValue: { getPool: () => pool } },
      ],
    }).compile();
    service = module.get(TeamService);
    app = module.createNestApplication();
    app.use((req: Request, res: Response, next: NextFunction) => {
      const sub = req.get('test-user');
      if (sub) Object.assign(req, { user: { sub, role: 'user' } });
      next();
    });
    app.useGlobalGuards(module.get(RolesGuard));
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    server = app.getHttpServer() as Server;
    for (const user of users)
      await pool.query(
        "INSERT INTO users(id,first_name,second_name,cedula,email,password,is_active) VALUES($1,'Ana','Paz',$2,$3,'!',true)",
        [
          user,
          String(Math.floor(Math.random() * 9e9) + 1e9),
          user + '@example.invalid',
        ],
      );
    for (const [shop, user, customer] of [
      [a, owner, 'Cliente A'],
      [b, other, 'Cliente B'],
    ]) {
      await pool.query(
        "INSERT INTO businesses(id,owner_id,name) VALUES($1,$2,'Local')",
        [shop, user],
      );
      await pool.query(
        "INSERT INTO business_products(business_id,id,name,portions,packaging,price) VALUES($1,$2,'Café',1,0,500)",
        [shop, quote],
      );
      await pool.query(
        'INSERT INTO business_quotes(business_id,id,product,snapshot) VALUES($1,$2,$2,$3)',
        [
          shop,
          quote,
          { product: { name: 'Café' }, quantity: 2, cost: 100, sale: 500 },
        ],
      );
      await pool.query(
        "INSERT INTO business_customers(business_id,id,name,phone) VALUES($1,$2,$3,'0000000000')",
        [shop, quote, customer],
      );
      await pool.query(
        "INSERT INTO business_orders(business_id,quote,customer,delivery,starts,finishes,notes) VALUES($1,$2,$2,'2026-12-28T16:00:00Z','2026-12-28T14:00:00Z','2026-12-28T15:00:00Z','privado')",
        [shop, quote],
      );
    }
    await pool.query(
      "INSERT INTO business_memberships(business_id,user_id,role) VALUES ($1,$3,'seller'),($2,$3,'operator'),($1,$4,'manager'),($1,$5,'seller')",
      [a, b, employee, manager, temporary],
    );
  });
  afterAll(async () => {
    await app?.close();
    await pool.query(
      'DELETE FROM soma_service_events WHERE target=ANY($1::uuid[])',
      [users],
    );
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [users]);
    await pool.end();
  });
  it('separa los perfiles de una cuenta incluso con nombres e identificadores de pedido iguales', async () => {
    expect(await businessContext(pool, employee)).toBeNull();
    const list = await get(employee).expect(200);
    expect(list.body).toEqual(
      expect.arrayContaining([
        { id: a, name: 'Local', role: 'seller', permissions: ['orders'] },
        { id: b, name: 'Local', role: 'operator', permissions: ['production'] },
      ]),
    );
    const orders = await get(employee, '/' + a + '/orders').expect(200);
    expect(orders.body).toEqual([
      {
        quote,
        status: 'confirmed',
        customer: 'Cliente A',
        product: 'Café',
        quantity: 2,
        delivery: '2026-12-28T16:00:00.000Z',
      },
    ]);
    const production = await get(employee, '/' + b + '/production').expect(200);
    expect(production.body).toEqual([
      {
        quote,
        status: 'confirmed',
        product: 'Café',
        quantity: 2,
        delivery: '2026-12-28T16:00:00.000Z',
        starts: '2026-12-28T14:00:00.000Z',
        finishes: '2026-12-28T15:00:00.000Z',
      },
    ]);
    await get(employee, '/' + a + '/production').expect(403);
    await get(employee, '/' + b + '/orders').expect(403);
  });
  it('limita al administrador a las dos agendas y rechaza accesos ajenos', async () => {
    await request(server).get(base).expect(403);
    await get(manager, '/' + a + '/orders').expect(200);
    await get(manager, '/' + a + '/production').expect(200);
    await get(manager, '/' + a + '/team').expect(403);
    await get(outsider, '/' + a + '/orders').expect(404);
    await get(owner, '/' + b + '/team').expect(404);
    await get(employee, '/invalid/orders').expect(400);
  });
  it('impide retirar al titular o conceder su rol', async () => {
    const members = await service.members(owner, a);
    const revision = members.find((m) => m.userId === owner)?.revision;
    await change(owner, { userId: owner, revision, action: 'revoke' }).expect(
      409,
    );
    await change(owner, { userId: employee, revision, action: 'owner' }).expect(
      400,
    );
    await expect(
      pool.query(
        "UPDATE business_memberships SET role='seller' WHERE user_id=$1",
        [owner],
      ),
    ).rejects.toMatchObject({ code: '23503' });
  });
  it('revalida el acceso en cada petición y rechaza cambios con una versión anterior', async () => {
    const current = async () =>
      (await service.members(owner, a)).find((m) => m.userId === temporary)
        ?.revision;
    const update = {
      userId: temporary,
      revision: await current(),
      action: 'operator',
    };
    await change(manager, update).expect(403);
    await change(owner, update).expect(201);
    await get(temporary, '/' + a + '/orders').expect(403);
    await get(temporary, '/' + a + '/production').expect(200);
    await change(owner, { ...update, action: 'revoke' }).expect(409);
    await change(owner, {
      ...update,
      revision: await current(),
      action: 'revoke',
    }).expect(201);
    await get(temporary, '/' + a + '/production').expect(404);
  });
  it('aplica la pausa del titular solo a su equipo', async () => {
    try {
      await pool.query(
        "INSERT INTO soma_service_events(target,service,plan,action,starts,ends,cents,units,months,actor) VALUES($1,'business','business','pause',current_date,current_date+30,375,1,1,'local')",
        [owner],
      );
      await get(employee, '/' + a + '/orders').expect(404);
      await get(employee, '/' + b + '/production').expect(200);
      expect(await service.workspaces(employee)).toHaveLength(1);
    } finally {
      await pool.query('DELETE FROM soma_service_events WHERE target=$1', [
        owner,
      ]);
    }
  });
  it('acepta solo un cambio concurrente para una misma revisión', async () => {
    await pool.query(
      "INSERT INTO business_memberships(business_id,user_id,role) VALUES ($1,$2,'seller')",
      [a, outsider],
    );
    try {
      const members = await service.members(owner, a);
      const revision = members.find((m) => m.userId === outsider)?.revision;
      const results = await Promise.all(
        ['manager', 'operator'].map((action) =>
          change(owner, { userId: outsider, revision, action }),
        ),
      );
      expect(results.map((response) => response.status).sort()).toEqual([
        201, 409,
      ]);
      const [workspace] = await service.workspaces(outsider);
      expect(workspace.role).toBe(
        results[0].status === 201 ? 'manager' : 'operator',
      );
    } finally {
      await pool.query(
        'DELETE FROM business_memberships WHERE business_id=$1 AND user_id=$2',
        [a, outsider],
      );
    }
  });
  const post = (user: string, path: string, data: object) =>
    request(server)
      .post(base + '/' + path)
      .set('test-user', user)
      .send(data);
  const invite = { email: outsider + '@example.invalid', role: 'seller' };
  it('solo permite al destinatario aceptar una vez y nunca concede el rol de titular', async () => {
    try {
      await post(manager, a + '/invitations', invite).expect(403);
      await post(owner, a + '/invitations', {
        ...invite,
        role: 'owner',
      }).expect(400);
      await post(owner, a + '/invitations', {
        ...invite,
        email: employee + '@example.invalid',
      }).expect(409);
      await post(owner, a + '/invitations', invite).expect(201);
      await post(owner, a + '/invitations', invite).expect(409);
      const [{ id }] = await service.pending(owner, a);
      await get(outsider, '/inbox')
        .expect(200)
        .expect((res) =>
          expect(res.body).toMatchObject({
            workspaces: [],
            invitations: [{ id, role: 'seller' }],
          }),
        );
      await get(outsider, '/' + a + '/orders').expect(404);
      await post(other, 'reply', { id, action: 'accept' }).expect(404);
      await post(other, b + '/cancel', { id }).expect(409);
      const replies = await Promise.all(
        [1, 2].map(() => post(outsider, 'reply', { id, action: 'accept' })),
      );
      expect(replies.map((r) => r.status).sort()).toEqual([201, 404]);
      await get(outsider, '/' + a + '/orders').expect(200);
      await get(outsider, '/' + a + '/team').expect(403);
      expect(await service.pending(owner, a)).toEqual([]);
    } finally {
      await pool.query('DELETE FROM business_memberships WHERE user_id=$1', [
        outsider,
      ]);
      await pool.query('DELETE FROM business_invitations WHERE recipient=$1', [
        outsider,
      ]);
    }
  });
  it('permite cancelar, rechazar y renovar sin reactivar la invitación anterior', async () => {
    const send = async () => {
      await post(owner, a + '/invitations', invite).expect(201);
      return (await service.inbox(outsider)).invitations[0].id;
    };
    const cancelled = await send();
    await post(owner, a + '/cancel', { id: cancelled }).expect(201);
    await post(outsider, 'reply', { id: cancelled, action: 'accept' }).expect(
      404,
    );
    await post(outsider, 'reply', {
      id: await send(),
      action: 'decline',
    }).expect(201);
    const expired = await send();
    await pool.query(
      'UPDATE business_invitations SET expires=now() WHERE id=$1',
      [expired],
    );
    await post(outsider, 'reply', { id: expired, action: 'accept' }).expect(
      404,
    );
    expect((await service.inbox(outsider)).invitations).toEqual([]);
    expect(await send()).not.toBe(expired);
    await post(outsider, 'reply', { id: expired, action: 'accept' }).expect(
      404,
    );
    expect(await service.workspaces(outsider)).toEqual([]);
  });
  it('oculta las invitaciones al pausar el plan y conserva el destinatario original', async () => {
    const target = manager;
    const invitation = {
      email: target.toUpperCase() + '@EXAMPLE.INVALID',
      role: 'operator',
    };
    try {
      await post(other, b + '/invitations', invitation).expect(201);
      const [{ id }] = (await service.inbox(target)).invitations;
      await pool.query(
        "INSERT INTO soma_service_events(target,service,plan,action,starts,ends,cents,units,months,actor) VALUES($1,'business','business','pause',current_date,current_date+30,375,1,1,'local')",
        [other],
      );
      expect((await service.inbox(target)).invitations).toEqual([]);
      await post(target, 'reply', { id, action: 'accept' }).expect(404);
      await pool.query('DELETE FROM soma_service_events WHERE target=$1', [
        other,
      ]);
      expect((await service.inbox(target)).invitations).toMatchObject([
        { id, ownerName: 'Paz - Ana' },
      ]);
      await post(target, 'reply', { id, action: 'decline' }).expect(201);
    } finally {
      await pool.query('DELETE FROM soma_service_events WHERE target=$1', [
        other,
      ]);
    }
  });
});
