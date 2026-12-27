import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../database.service';
import type { BusinessRole, TeamChangeDto } from './dto/team.dto';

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

  private async withAccess<T>(
    user: string,
    shop: string,
    permission: Permission,
    work: (c: PoolClient) => Promise<T>,
  ) {
    const client = await this.db.getPool().connect();
    try {
      await client.query('BEGIN');
      const {
        rows: [member],
      } = await client.query<Membership>(
        membership + ' AND b.id=$2 FOR SHARE OF b,m',
        [user, shop],
      );
      if (!member) throw new NotFoundException('Negocio no disponible.');
      if (!permissions[member.role].includes(permission))
        throw new ForbiddenException(
          'Tu perfil no tiene acceso a esta sección.',
        );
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
