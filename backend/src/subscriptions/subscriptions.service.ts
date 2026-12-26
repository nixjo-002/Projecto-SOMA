import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { DEFAULT_CATEGORIES } from '../personal-management/personal-management.service';
import type { PlanDto, SubscriptionDto } from './dto/subscription.dto';

const today = "(now() AT TIME ZONE 'America/Guayaquil')::date";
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
const fields = `id,target,service,plan,action,starts::text,ends::text,cents,units,months,reference,created, (created AT TIME ZONE 'America/Guayaquil')::date::text AS "recordedOn"`;

@Injectable()
export class SubscriptionsService {
  constructor(private db: DatabaseService) {}
  async list() {
    const pool = this.db.getPool();
    const [plans, users, groups, events, date, payouts] = await Promise.all([
      pool.query(
        "SELECT * FROM soma_plans WHERE service <> 'group' ORDER BY cents,code",
      ),
      pool.query(
        `SELECT u.id,u.first_name,u.middle_name,u.second_name AS last_name,u.second_last_name,u.cedula,p.is_active AS personal FROM users u LEFT JOIN personal_profiles p ON u.id=p.user_id WHERE u.closed_at IS NULL AND u.account_owner_id IS NULL AND NOT coalesce(u.is_soma,false) ORDER BY u.second_name,u.first_name`,
      ),
      pool.query(
        `SELECT g.id,g.name,g.cycle_year,g.slug,
          g.modules_config->'adminFee'->>'amount' AS amount,
          g.modules_config->'adminFee'->>'enabled' = 'true' AS enabled FROM savings_groups g ORDER BY cycle_year DESC,name`,
      ),
      pool.query<Event>(
        `SELECT ${fields} FROM soma_service_events ORDER BY id DESC`,
      ),
      pool.query<{ day: string }>(`SELECT ${today}::text AS day`),
      pool.query<{
        groupId: string;
        day: string;
        cents: number;
        savings: number;
        fund: number;
      }>(`
        SELECT p.group_id AS "groupId", p.paid_on::text AS day, p.period,
               u.first_name,u.middle_name,u.second_name AS last_name,u.second_last_name,
               (p.total*100)::float8 AS cents,
               (coalesce(sum(a.fee_out + a.agasajo_out),0)*100)::float8 AS savings,
               (coalesce(sum(a.fund_out),0)*100)::float8 AS fund
        FROM admin_fee_payouts p
        JOIN users u ON u.id=p.recipient_user_id
        LEFT JOIN admin_fee_advances a ON a.payout_id=p.id
        WHERE p.reversed_at IS NULL
        GROUP BY p.id,u.id ORDER BY p.paid_on DESC,p.id`),
    ]);
    return {
      plans: plans.rows,
      users: users.rows,
      groups: groups.rows,
      events: events.rows,
      payouts: payouts.rows,
      today: date.rows[0].day,
    };
  }
  async price(d: PlanDto) {
    const result = await this.db
      .getPool()
      .query(
        `UPDATE soma_plans SET months=$1,cents=$2,revision=revision+1 WHERE code=$3 AND service<>'group' AND revision=$4 RETURNING revision`,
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
        `SELECT service FROM soma_plans WHERE code=$1 AND service<>'group' AND revision=$2 AND cents=$3 AND months=$4 AND ${today}=$5 FOR SHARE`,
        [d.plan, d.revision, d.cents, d.months, d.today],
      );
      if (!plan) throw stale();
      const target = await c.query(
        'SELECT id FROM users WHERE id=$1 AND closed_at IS NULL AND account_owner_id IS NULL AND NOT coalesce(is_soma,false) FOR UPDATE',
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
        if (d.units !== 1) throw stale();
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
