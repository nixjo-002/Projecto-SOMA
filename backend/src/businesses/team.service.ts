import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../database.service';
import type {
  BusinessRole,
  TeamChangeDto,
  TeamInviteDto,
  InvitationReplyDto,
} from './dto/team.dto';

type Permission = 'orders' | 'production' | 'team';
const permissions: Record<BusinessRole, readonly Permission[]> = {
  owner: ['orders', 'production', 'team'],
  manager: ['orders', 'production'],
  seller: ['orders'],
  operator: ['production'],
};

type Membership = { id: string; name: string; role: BusinessRole };
const membership = `SELECT b.id,b.name,m.role FROM business_memberships m
 JOIN businesses b ON b.id=m.business_id
 WHERE m.user_id=$1 AND soma_access(b.owner_id,'business') IN ('legacy','business','web')`;

@Injectable()
export class TeamService {
  constructor(private db: DatabaseService) {}

  async workspaces(user: string) {
    const { rows } = await this.db
      .getPool()
      .query<Membership>(membership + ' ORDER BY b.name,b.id', [user]);
    return rows.map((shop) => ({
      ...shop,
      permissions: permissions[shop.role],
    }));
  }

  private async transaction<T>(work: (c: PoolClient) => Promise<T>) {
    const client = await this.db.getPool().connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async withAccess<T>(
    user: string,
    shop: string,
    permission: Permission,
    work: (c: PoolClient) => Promise<T>,
  ) {
    return this.transaction(async (client) => {
      const {
        rows: [member],
      } = await client.query<Membership>(
        membership +
          ' AND b.id=$2 ' +
          (permission === 'team' ? 'FOR UPDATE OF b,m' : 'FOR SHARE OF b,m'),
        [user, shop],
      );
      if (!member) throw new NotFoundException('Negocio no disponible.');
      if (!permissions[member.role].includes(permission))
        throw new ForbiddenException(
          'Tu perfil no tiene acceso a esta sección.',
        );
      return work(client);
    });
  }

  pending(user: string, shop: string) {
    return this.withAccess(user, shop, 'team', async (c) => {
      const { rows } = await c.query<{
        id: string;
        email: string;
        role: BusinessRole;
        expires: Date;
      }>(
        'SELECT id,email,role,expires FROM business_invitations WHERE business_id=$1 AND expires>now() ORDER BY expires',
        [shop],
      );
      return rows;
    });
  }

  invite(user: string, shop: string, d: TeamInviteDto) {
    return this.withAccess(user, shop, 'team', async (c) => {
      const result = await c.query(
        `
        WITH candidates AS (
          SELECT id FROM users WHERE lower(trim(email))=lower($2)
          AND closed_at IS NULL AND is_active AND account_owner_id IS NULL AND NOT coalesce(is_soma,false)
        )
        INSERT INTO business_invitations(business_id,recipient,email,role)
        SELECT $1,u.id,$2,$3 FROM candidates u WHERE (SELECT count(*) FROM candidates)=1
          AND NOT EXISTS(SELECT FROM business_memberships WHERE business_id=$1 AND user_id=u.id)
        ON CONFLICT(business_id,recipient) DO UPDATE SET id=excluded.id,email=excluded.email,
          role=excluded.role,expires=excluded.expires WHERE business_invitations.expires<=now()`,
        [shop, d.email, d.role],
      );
      if (!result.rowCount)
        throw new ConflictException(
          'Revisa el correo de la cuenta SOMA y si la persona ya figura en el equipo o en las invitaciones.',
        );
      return { sent: true };
    });
  }

  cancel(user: string, shop: string, id: string) {
    return this.withAccess(user, shop, 'team', async (c) => {
      const result = await c.query(
        'DELETE FROM business_invitations WHERE business_id=$1 AND id=$2',
        [shop, id],
      );
      if (!result.rowCount)
        throw new ConflictException(
          'La invitación ya no está pendiente. Actualiza el equipo.',
        );
      return { cancelled: true };
    });
  }

  async inbox(user: string) {
    const { rows } = await this.db.getPool().query<{
      id: string;
      name: string;
      role: BusinessRole;
      ownerName: string;
      expires: Date | null;
    }>(
      `
      SELECT entries.id,b.name,entries.role,entries.expires,
        concat_ws(' ',u.second_name,nullif(u.second_last_name,'')) || ' - ' ||
        concat_ws(' ',u.first_name,nullif(u.middle_name,'')) AS "ownerName"
      FROM (
        SELECT business_id,business_id AS id,role,NULL::timestamptz AS expires
        FROM business_memberships WHERE user_id=$1 AND role<>'owner'
        UNION ALL
        SELECT business_id,id,role,expires FROM business_invitations WHERE recipient=$1 AND expires>now()
      ) entries
      JOIN businesses b ON b.id=entries.business_id JOIN users u ON u.id=b.owner_id
      WHERE soma_access(b.owner_id,'business') IN ('legacy','web','business')
      ORDER BY entries.expires,b.name,entries.id`,
      [user],
    );
    return {
      workspaces: rows.filter((entry) => !entry.expires),
      invitations: rows.filter((entry) => entry.expires),
    };
  }

  reply(user: string, d: InvitationReplyDto) {
    return this.transaction(async (c) => {
      const found = await c.query<{ id: string }>(
        `
        SELECT b.id FROM businesses b JOIN business_invitations i ON i.business_id=b.id
        WHERE i.id=$1 AND i.recipient=$2 FOR UPDATE OF b`,
        [d.id, user],
      );
      const shop = found.rows[0]?.id;
      if (!shop)
        throw new NotFoundException('La invitación ya no está disponible.');
      const result = await c.query<{ role: BusinessRole }>(
        `
        DELETE FROM business_invitations i USING businesses b
        WHERE i.id=$1 AND i.recipient=$2 AND i.business_id=$3 AND b.id=i.business_id
        AND i.expires>clock_timestamp() AND soma_access(b.owner_id,'business') IN ('legacy','web','business')
        RETURNING i.role`,
        [d.id, user, shop],
      );
      if (!result.rowCount)
        throw new NotFoundException('La invitación ya no está disponible.');
      if (d.action === 'accept') {
        const inserted = await c.query(
          'INSERT INTO business_memberships(business_id,user_id,role) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
          [shop, user, result.rows[0].role],
        );
        if (!inserted.rowCount)
          throw new ConflictException('Ya tienes acceso a este negocio.');
      }
      return { accepted: d.action === 'accept' };
    });
  }

  agenda(user: string, shop: string, view: 'orders' | 'production') {
    return this.withAccess(user, shop, view, async (c) => {
      const commercial = view === 'orders';
      const { rows } = await c.query<{
        quote: string;
        product: string;
        quantity: number;
        delivery: Date;
        status: string;
        customer?: string;
        starts?: Date;
        finishes?: Date;
      }>(
        `
        SELECT o.quote,o.status,o.delivery,q.snapshot->'product'->>'name' AS product,
          q.snapshot->'quantity' AS quantity,
          ${commercial ? 'customer.name AS customer' : 'o.starts,o.finishes'}
        FROM business_orders o
        JOIN business_quotes q ON q.business_id=o.business_id AND q.id=o.quote
        ${commercial ? 'JOIN business_customers customer ON customer.business_id=o.business_id AND customer.id=o.customer' : ''}
        WHERE o.business_id=$1 AND o.status IN ('confirmed','preparing'${commercial ? ",'ready'" : ''})
        ORDER BY ${commercial ? 'o.delivery' : 'o.starts'},o.quote`,
        [shop],
      );
      return rows;
    });
  }

  members(user: string, shop: string) {
    return this.withAccess(user, shop, 'team', async (c) => {
      const { rows } = await c.query<{
        userId: string;
        name: string;
        role: BusinessRole;
        revision: string;
      }>(
        `
        SELECT m.user_id AS "userId",m.role,m.revision,
          concat_ws(' ',u.second_name,nullif(u.second_last_name,'')) || ' - ' ||
          concat_ws(' ',u.first_name,nullif(u.middle_name,'')) AS name
        FROM business_memberships m JOIN users u ON u.id=m.user_id
        WHERE m.business_id=$1 ORDER BY m.role='owner' DESC,name,m.user_id`,
        [shop],
      );
      return rows;
    });
  }

  change(user: string, shop: string, d: TeamChangeDto) {
    return this.withAccess(user, shop, 'team', async (c) => {
      const match =
        "WHERE business_id=$1 AND user_id=$2 AND revision=$3 AND role<>'owner'";
      const args = [shop, d.userId, d.revision];
      const result =
        d.action === 'revoke'
          ? await c.query('DELETE FROM business_memberships ' + match, args)
          : await c.query(
              'UPDATE business_memberships SET role=$4,revision=gen_random_uuid() ' +
                match,
              [...args, d.action],
            );
      if (!result.rowCount)
        throw new ConflictException(
          'No se pudo modificar ese acceso. Actualiza el equipo.',
        );
      return { updated: true };
    });
  }
}
