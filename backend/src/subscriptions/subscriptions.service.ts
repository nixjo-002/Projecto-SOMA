import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { DEFAULT_CATEGORIES } from '../personal-management/personal-management.service';
import type { PlanDto, SubscriptionDto } from './dto/subscription.dto';

const today = "(now() AT TIME ZONE 'America/Guayaquil')::date";
const members =
  "SELECT count(*)::int FROM group_members gm JOIN users u ON u.id=gm.user_id WHERE gm.group_id=g.id AND coalesce(gm.status,'active')='active' AND NOT coalesce(u.is_soma,false)";
const stale = () =>
  new ConflictException('Los datos cambiaron. Actualiza antes de confirmar.');
type Event = {
  id: string;
  plan: string;
  action: string;
  starts: string;
  ends: string;
  units: number;
  cents: number;
  months: number;
};
const fields =
  'id,target,service,plan,action,starts::text,ends::text,cents,units,months,reference,created';

@Injectable()
export class SubscriptionsService {
  constructor(private db: DatabaseService) {}
  async list() {
    const pool = this.db.getPool();
    const [plans, users, groups, events, date] = await Promise.all([
      pool.query('SELECT * FROM soma_plans ORDER BY cents,code'),
      pool.query(
        `SELECT u.id,u.first_name,u.middle_name,u.second_name AS last_name,u.second_last_name,u.cedula,p.is_active AS personal FROM users u LEFT JOIN personal_profiles p ON u.id=p.user_id WHERE u.closed_at IS NULL AND u.account_owner_id IS NULL AND NOT coalesce(u.is_soma,false) ORDER BY u.second_name,u.first_name`,
      ),
      pool.query(
        `SELECT g.id,g.name,g.cycle_year,(${members}) AS units FROM savings_groups g ORDER BY cycle_year DESC,name`,
      ),
      pool.query<Event>(
        `SELECT ${fields} FROM soma_service_events ORDER BY id DESC`,
      ),
      pool.query<{ day: string }>(`SELECT ${today}::text AS day`),
    ]);
    return {
      plans: plans.rows,
      users: users.rows,
      groups: groups.rows,
      events: events.rows,
      today: date.rows[0].day,
    };
  }
  async price(d: PlanDto) {
    const result = await this.db
      .getPool()
      .query(
        'UPDATE soma_plans SET months=$1,cents=$2,revision=revision+1 WHERE code=$3 AND revision=$4 RETURNING revision',
        [d.months, d.cents, d.plan, d.revision],
      );
    if (!result.rowCount) throw stale();
    return { ok: true };
  }
  async record(actor: string, d: SubscriptionDto) {
    const c = await this.db.getPool().connect();
    try {
      await c.query('BEGIN');
      const {
        rows: [plan],
      } = await c.query<{ service: string }>(
        `SELECT service FROM soma_plans WHERE code=$1 AND revision=$2 AND cents=$3 AND months=$4 AND ${today}=$5 FOR SHARE`,
        [d.plan, d.revision, d.cents, d.months, d.today],
      );
      if (!plan) throw stale();
      const group = plan.service === 'group';
      const target = await c.query(
        group
          ? 'SELECT id FROM savings_groups WHERE id=$1 FOR UPDATE'
          : 'SELECT id FROM users WHERE id=$1 AND closed_at IS NULL AND account_owner_id IS NULL AND NOT coalesce(is_soma,false) FOR UPDATE',
        [d.target],
      );
      if (!target.rowCount)
        throw new NotFoundException('Cuenta no disponible.');
      const {
        rows: [last],
      } = await c.query<Event>(
        `SELECT ${fields} FROM soma_service_events WHERE target=$1 AND service=$2 ORDER BY id DESC LIMIT 1`,
        [d.target, plan.service],
      );
      if ((last?.id ?? '0') !== d.previous) throw stale();
      const active = last && last.ends > d.today;
      const payment = d.action === 'payment';
      let reference: string | null = null;
      if (payment) {
        reference = d.reference.trim();
        if (!reference || !d.units)
          throw new ConflictException(
            'Indica un comprobante y una cantidad válida.',
          );
        if (active && last.plan !== d.plan)
          throw new ConflictException(
            'Espera al vencimiento para cambiar de plan.',
          );
        const units = group
          ? (
              await c.query<{ units: number }>(
                `SELECT (${members}) AS units FROM savings_groups g WHERE id=$1`,
                [d.target],
              )
            ).rows[0].units
          : 1;
        if (units !== d.units) throw stale();
        if (plan.service === 'personal') {
          await c.query(
            `INSERT INTO personal_profiles(user_id,opening_balance,opening_balance_date,is_active) VALUES($1,0,$2,true) ON CONFLICT(user_id) DO UPDATE SET is_active=true`,
            [d.target, d.today],
          );
          for (const category of DEFAULT_CATEGORIES)
            await c.query(
              'INSERT INTO personal_categories(user_id,kind,name,color) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',
              [d.target, ...category],
            );
        }
      } else if (
        !active ||
        last.plan !== d.plan ||
        (last.action === 'pause') !== (d.action === 'resume')
      )
        throw stale();
      const starts = payment ? (active ? last.ends : d.today) : last.starts;
      const result = await c.query<{ id: string }>(
        `INSERT INTO soma_service_events(target,service,plan,action,starts,ends,cents,units,months,reference,actor)
 VALUES ($1,$2,$3,$4,$5,coalesce($6::date,($5::date+make_interval(months=>$9))::date),$7,$8,$9,$10,$11) RETURNING id`,
        [
          d.target,
          plan.service,
          d.plan,
          d.action,
          starts,
          payment ? null : last.ends,
          payment ? d.cents : last.cents,
          payment ? d.units : last.units,
          payment ? d.months : last.months,
          reference,
          actor,
        ],
      );
      await c.query('COMMIT');
      return result.rows[0];
    } catch (e) {
      await c.query('ROLLBACK');
      if (
        (e as { constraint?: string }).constraint === 'soma_payment_reference'
      )
        throw new ConflictException('Ese comprobante ya está registrado.');
      throw e;
    } finally {
      c.release();
    }
  }
}
