import { PGlite } from '@electric-sql/pglite';
import type { DatabaseService } from '../database.service';
import { EventsService } from './events.service';

it('limita las vinculaciones al titular y no devuelve secretos ni el dispositivo interno', async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE TABLE auth_device_links(subject text,device_name text,device_id text,secret_hash text,created_at timestamptz,revoked_at timestamptz,revoked_reason text);
 INSERT INTO auth_device_links VALUES ('a','teléfono','interno','secreto',now()-interval '3 days',now()-interval '2 days','PIN fallido 5 veces'),
 ('b','ajeno','interno','secreto',now(),null,null),('a','segundo','interno','secreto',now()-interval '1 day',now(),'vinculado de nuevo')`);
    const service = new EventsService(db as unknown as DatabaseService);
    const events = (await service.security('a')) as {
      device: string;
      kind: string;
    }[];
    expect(events.map((e) => e.kind)).toEqual([
      'revoked',
      'linked',
      'blocked',
      'linked',
    ]);
    expect(events.map((e) => e.device)).not.toContain('ajeno');
    expect(Object.keys(events[0]).sort()).toEqual(['at', 'device', 'kind']);
    expect(await service.security('c')).toEqual([]);
  } finally {
    await db.close();
  }
}, 30000);
