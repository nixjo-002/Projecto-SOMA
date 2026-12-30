import { Cron } from '@nestjs/schedule';
import { renewCourtesies } from './monthly-courtesy';
import { webQuote, type BusinessRate } from './web-change';
import { currentBusinessId } from '../businesses/business-context';
import type { Pool } from 'pg';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { DEFAULT_CATEGORIES } from '../personal-management/personal-management.service';
import { proofImage } from '../common/proof-image';
import type {
  InstructionsDto,
  PlanDto,
  ReviewDto,
  RenewalDto,
  SubscriptionDto,
} from './dto/subscription.dto';

const today = "(now() AT TIME ZONE 'America/Guayaquil')::date";
const promotion = `CASE WHEN e.id IS NULL AND p.promo_end>=${today} THEN p.promo ELSE 0 END`;
const stale = () =>
  new ConflictException('Los datos cambiaron. Actualiza antes de confirmar.');
type Event = {
  target: string;
  webUntil: string | null;
  webQuote?: ReturnType<typeof webQuote>;
  id: string;
  plan: string;
  action: string;
  grace: number;
  accessUntil: string;
  starts: string;
  ends: string;
  units: number;
  cents: number;
  months: number;
};
const fields = `id,auto_renew AS "autoRenew",renewed_from IS NOT NULL AS "automatic",target,service,plan,action,web_change AS "webChange",web_until::text AS "webUntil",starts::text,ends::text,grace,(ends+grace)::text AS "accessUntil",cents,units,months,reference,actor,discount,trial,reason,created, (created AT TIME ZONE 'America/Guayaquil')::date::text AS "recordedOn"`;

export function subscriptionPayouts(pool: Pick<Pool, 'query'>) {
  return pool.query<{
    id: string;
    reconciliation: string;
    paid: number;
    coveredSavings: number;
    coveredFund: number;
    groupId: string;
    day: string;
    cents: number;
    savings: number;
    fund: number;
  }>(`
        SELECT p.id, p.group_id AS "groupId", p.paid_on::text AS day, p.period,
               (p.paid_total*100)::float8 AS paid,
               (p.covered_savings*100)::float8 AS "coveredSavings",
               (p.covered_fund*100)::float8 AS "coveredFund",
               CASE WHEN t.id IS NULL THEN 'missing'
                    WHEN t.voided_at IS NOT NULL THEN 'voided'
                    WHEN t.user_id IS DISTINCT FROM p.recipient_user_id THEN 'recipient'
                    WHEN t.kind IS DISTINCT FROM 'income' THEN 'kind'
                    WHEN t.amount IS DISTINCT FROM p.total THEN 'amount'
                    WHEN t.occurred_on IS DISTINCT FROM p.paid_on THEN 'date'
                    ELSE 'matched' END AS reconciliation,
               u.first_name,u.middle_name,u.second_name AS last_name,u.second_last_name,
               (p.total*100)::float8 AS cents,
               (coalesce(sum(a.fee_out + a.agasajo_out),0)*100)::float8 AS savings,
               (coalesce(sum(a.fund_out),0)*100)::float8 AS fund
        FROM admin_fee_payouts p
        JOIN users u ON u.id=p.recipient_user_id
        LEFT JOIN personal_transactions t ON t.id=p.personal_transaction_id
        LEFT JOIN admin_fee_advances a ON a.payout_id=p.id
        WHERE p.reversed_at IS NULL
        GROUP BY p.id,u.id,t.id ORDER BY p.paid_on DESC,p.id`);
}

@Injectable()
export class SubscriptionsService {
  constructor(private db: DatabaseService) {}
  @Cron('*/5 * * * *', { timeZone: 'America/Guayaquil' })
  async renewMonthly() {
    return renewCourtesies(this.db.getPool());
  }
  async list() {
    const pool = this.db.getPool();
    const [
      plans,
      users,
      groups,
      events,
      date,
      payouts,
      pending,
      changes,
      settings,
    ] = await Promise.all([
      pool.query<BusinessRate>(
        "SELECT *,promo_end::text AS promo_end FROM soma_plans WHERE service <> 'group' ORDER BY cents,code",
      ),
      pool.query(
        `SELECT u.id,u.first_name,u.middle_name,u.second_name AS last_name,u.second_last_name,u.cedula,
          u.telefono,u.is_active AS active,p.is_active AS personal,
          coalesce((SELECT json_agg(json_build_object('id',gm.group_id,'status',gm.status,'admin',gm.is_group_admin))
                    FROM group_members gm WHERE gm.user_id=u.id),'[]') AS memberships
          FROM users u LEFT JOIN personal_profiles p ON u.id=p.user_id WHERE u.closed_at IS NULL AND u.account_owner_id IS NULL AND NOT coalesce(u.is_soma,false) ORDER BY u.second_name,u.first_name`,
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
      subscriptionPayouts(pool),
      pool.query(
        `SELECT id,target,plan,reference,cents,months,submitted,upgrade_end::text AS "upgradeEnd",previous IS NULL AS enrollment FROM soma_renewals WHERE reviewed IS NULL ORDER BY submitted`,
      ),
      pool.query(`SELECT plan, revision, actor, before_terms AS "before", after_terms AS "after",
          (created AT TIME ZONE 'America/Guayaquil')::date::text AS day
          FROM soma_plan_changes ORDER BY created DESC LIMIT 100`),
      pool.query<{ instructions: string; revision: number }>(
        'SELECT instructions,revision FROM soma_payment_instructions',
      ),
    ]);
    const histories = new Map<string, Event[]>();
    for (const event of events.rows) {
      if (event.plan !== 'business' && event.plan !== 'web') continue;
      if (!histories.has(event.target)) histories.set(event.target, []);
      histories.get(event.target)!.push(event);
    }
    for (const history of histories.values())
      history[0].webQuote = webQuote(date.rows[0].day, history, plans.rows);
    return {
      settings: settings.rows[0],
      changes: changes.rows,
      pending: pending.rows,
      plans: plans.rows,
      users: users.rows,
      groups: groups.rows,
      events: events.rows,
      payouts: payouts.rows,
      today: date.rows[0].day,
    };
  }
  async updateInstructions(actor: string, d: InstructionsDto) {
    const result = await this.db
      .getPool()
      .query(
        'UPDATE soma_payment_instructions SET instructions=$1,revision=revision+1,actor=$2,updated=now() WHERE revision=$3',
        [d.instructions.trim(), actor, d.revision],
      );
    if (!result.rowCount) throw stale();
    return { ok: true };
  }
  async mine(target: string) {
    const { rows } = await this.db
      .getPool()
      .query<{ today: string; previous: string; plan: string; days: number }>(
        `
 SELECT ${today}::text AS today,coalesce(e.id::text,'0') AS previous,p.code AS plan,p.title,coalesce(e.auto_renew,false) AS "autoRenew",
 (e.renewed_from IS NOT NULL AND e.ends>${today} AND e.created>now()-interval '7 days') AS "courtesyRenewed",
 e.web_until::text AS "webUntil",r.upgrade_end::text AS "upgradeEnd",
 CASE WHEN r.reviewed IS NULL AND r.id IS NOT NULL THEN r.cents ELSE p.cents-${promotion} END AS cents,
 CASE WHEN r.id IS NULL OR r.reviewed IS NOT NULL THEN ${promotion} ELSE 0 END AS promo,
 p.promo_end::text AS "promoEnd",
 CASE WHEN r.reviewed IS NULL THEN coalesce(r.months,p.months) ELSE p.months END AS months,
 p.revision,p.reminder,p.grace,s.instructions,s.revision AS "instructionRevision",
 CASE WHEN e.action='resume' THEN (SELECT t.trial FROM soma_service_events t
 WHERE t.target=$1 AND t.service=p.service AND t.trial IS NOT NULL AND t.ends=e.ends)
 ELSE e.trial END AS trial,e.ends::text AS ends,(e.ends+e.grace)::text AS "accessUntil",
 EXISTS(SELECT 1 FROM soma_renewals approved WHERE approved.payment=e.id AND approved.reviewed>now()-interval '24 hours') AS renewed,
 EXISTS(SELECT 1 FROM soma_renewals approved WHERE approved.payment=e.id AND approved.previous IS NULL AND approved.reviewed>now()-interval '24 hours') AS enrolled,
 coalesce(e.action='pause',false) AS paused, coalesce(e.ends-${today},0) AS days,
 r.id IS NOT NULL AND r.reviewed IS NULL AS pending,r.reason
 FROM soma_plans p CROSS JOIN (SELECT instructions,revision FROM soma_payment_instructions WHERE singleton LIMIT 1) s
 LEFT JOIN LATERAL (SELECT id,plan,ends,grace,action,trial,web_until,auto_renew,renewed_from,created FROM soma_service_events
 WHERE target=$1 AND service=p.service ORDER BY id DESC LIMIT 1) e ON true
 LEFT JOIN LATERAL (SELECT id,plan,reviewed,reason,cents,months,upgrade_end FROM soma_renewals
 WHERE target=$1 AND service=p.service AND (reviewed IS NULL OR ((plan=p.code OR upgrade_end IS NOT NULL) AND previous IS NOT DISTINCT FROM e.id))
 ORDER BY (reviewed IS NULL) DESC,submitted DESC LIMIT 1) r ON true
 WHERE p.service<>'group' AND (e.id IS NULL OR e.plan=p.code)
 AND (r.id IS NULL OR r.reviewed IS NOT NULL OR r.plan=p.code OR r.upgrade_end IS NOT NULL)
 ORDER BY p.service DESC,p.cents,p.code`,
        [target],
      );
    const shop = rows.find(
      (row) => row.previous !== '0' && ['business', 'web'].includes(row.plan),
    );
    if (shop) {
      const pool = this.db.getPool();
      const [rates, history] = await Promise.all([
        pool.query<BusinessRate>(
          "SELECT code,months,cents,revision FROM soma_plans WHERE service='business'",
        ),
        pool.query<Event>(
          `SELECT ${fields} FROM soma_service_events WHERE target=$1 AND service='business' AND ends>${today} ORDER BY id DESC`,
          [target],
        ),
      ]);
      if (history.rows[0]?.id === shop.previous)
        Object.assign(shop, {
          webQuote: webQuote(shop.today, history.rows, rates.rows),
        });
    }
    // Pre-store accounts retain only modules that were actually provisioned.
    const {
      rows: [modules],
    } = await this.db.getPool().query<{
      personal: boolean;
      business: boolean;
      id: string | null;
      name: string | null;
      identity: import('../businesses/panel-identity').PanelIdentity | null;
      reminders: number | null;
      deliveries: { open: number; next: string | null } | null;
    }>(
      `WITH modules AS MATERIALIZED (SELECT b.id,soma_access($1,'personal') <> 'off' AND EXISTS(
        SELECT 1 FROM personal_profiles WHERE user_id=$1 AND is_active
      ) AS personal,
      CASE soma_access($1,'business')
        WHEN 'legacy' THEN b.id IS NOT NULL
        WHEN 'off' THEN false
        ELSE true END AS business,b.name,b.panel_identity AS identity FROM (SELECT ${currentBusinessId} AS shop) u LEFT JOIN businesses b ON b.id=u.shop)
      SELECT personal,business,id,name,identity,
        CASE WHEN personal THEN (
          SELECT count(*)::int FROM personal_obligations
          WHERE user_id=$1 AND is_active AND due_on<=${today}
          AND (remind_after IS NULL OR remind_after<=now())
        ) + (
          SELECT count(*)::int FROM personal_plans
          WHERE user_id=$1 AND status='planned' AND planned_on<=${today}
        ) END AS reminders,
        CASE WHEN business AND id IS NOT NULL THEN (
          SELECT jsonb_build_object('open',count(DISTINCT coalesce(o.sale_cart,o.quote)),
            'next',to_char(min(o.delivery) AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD"T"HH24:MI'))
          FROM business_orders o WHERE o.business_id=modules.id
          AND o.status IN ('confirmed','preparing','ready')
        ) END AS deliveries
      FROM modules`,
      [target],
    );
    return {
      access: { personal: modules.personal, business: modules.business },
      home: { reminders: modules.reminders, deliveries: modules.deliveries },
      identity: modules.business ? modules.identity : null,
      shopId: modules.business ? modules.id : null,
      shopName: modules.business ? modules.name : null,
      plans: rows.filter((p) => p.previous !== '0'),
      offers: rows.filter((p) => p.previous === '0'),
      today: rows[0]?.today,
    };
  }
  async submit(target: string, d: RenewalDto) {
    if (d.webAction) return this.changeWeb(target, target, d, true);
    const reference = d.reference.trim();
    if (!reference)
      throw new ConflictException('Indica la referencia del pago.');
    const proof = await proofImage(d.proof);
    if (!proof) throw new ConflictException('Adjunta el comprobante.');
    const c = await this.db.getPool().connect();
    try {
      await c.query('BEGIN');
      // Match record() lock order so concurrent price edits cannot interleave with an enrollment.
      const plan = await c.query(
        "SELECT 1 FROM soma_plans WHERE code=$1 AND revision=$2 AND service<>'group' FOR SHARE",
        [d.plan, d.revision],
      );
      if (!plan.rowCount) throw stale();
      const owner = await c.query(
        'SELECT id FROM users WHERE id=$1 AND closed_at IS NULL AND account_owner_id IS NULL AND NOT coalesce(is_soma,false) FOR UPDATE',
        [target],
      );
      if (!owner.rowCount) throw stale();
      if (d.previous === '0') {
        const settings = await c.query(
          "SELECT 1 FROM soma_payment_instructions WHERE revision=$1 AND instructions<>'' FOR SHARE",
          [d.instructionRevision],
        );
        if (!settings.rowCount)
          throw new ConflictException(
            'Actualiza las instrucciones de pago antes de contratar.',
          );
      }
      const result = await c.query(
        `INSERT INTO soma_renewals(target,plan,service,previous,cents,months,grace,reference,proof,promo)
 SELECT $1,p.code,p.service,e.id,$4,p.months,p.grace,$7,$8,${promotion} FROM soma_plans p
 LEFT JOIN LATERAL (SELECT * FROM soma_service_events WHERE target=$1 AND service=p.service ORDER BY id DESC LIMIT 1) e ON true
 WHERE p.code=$2 AND p.service<>'group' AND p.revision=$3 AND p.cents-${promotion}=$4 AND p.months=$5
 AND ((e.id IS NULL AND $6::text='0') OR (e.id::text=$6 AND e.plan=p.code AND e.action<>'pause' AND NOT e.auto_renew AND e.ends<=${today}+7))
 AND NOT EXISTS(SELECT 1 FROM soma_service_events WHERE lower(reference)=lower($7))
 AND NOT EXISTS(SELECT 1 FROM soma_renewals WHERE target=$1 AND reviewed IS NULL AND lower(reference)=lower($7))
 ON CONFLICT DO NOTHING RETURNING id`,
        [
          target,
          d.plan,
          d.revision,
          d.cents,
          d.months,
          d.previous,
          reference,
          proof,
        ],
      );
      if (!result.rowCount)
        throw new ConflictException(
          'Revisa la referencia y actualiza el estado de tu plan antes de volver a enviar.',
        );
      await c.query('COMMIT');
      return { ok: true };
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      c.release();
    }
  }
  async proof(id: string) {
    const {
      rows: [row],
    } = await this.db
      .getPool()
      .query<{ proof: Buffer }>(
        'SELECT proof FROM soma_renewals WHERE id=$1 AND reviewed IS NULL',
        [id],
      );
    if (!row) throw stale();
    return { photo: row.proof.toString('base64') };
  }
  async review(actor: string, d: ReviewDto) {
    const pool = this.db.getPool();
    if (d.decision === 'reject') {
      if (!d.reason.trim())
        throw new ConflictException('Indica qué debe corregir el cliente.');
      const result = await pool.query(
        'UPDATE soma_renewals SET reviewed=now(),actor=$2,reason=$3 WHERE id=$1 AND reviewed IS NULL',
        [d.id, actor, d.reason.trim()],
      );
      if (!result.rowCount) throw stale();
      return { ok: true };
    }
    const upgrade = await pool.query<{ target: string }>(
      'SELECT target FROM soma_renewals WHERE id=$1 AND reviewed IS NULL AND upgrade_end IS NOT NULL',
      [d.id],
    );
    if (upgrade.rows[0])
      return this.changeWeb(
        actor,
        upgrade.rows[0].target,
        undefined,
        false,
        d.id,
      );
    const {
      rows: [pending],
    } = await pool.query<SubscriptionDto>(
      `SELECT r.target,r.plan,CASE WHEN r.previous IS NULL THEN '0' ELSE (SELECT id::text FROM soma_service_events WHERE target=r.target AND service=r.service ORDER BY id DESC LIMIT 1) END AS previous,r.cents,r.months,r.reference,p.revision,${today}::text AS today FROM soma_renewals r JOIN soma_plans p ON p.code=r.plan WHERE r.id=$1 AND r.reviewed IS NULL`,
      [d.id],
    );
    if (!pending) throw stale();
    return this.record(
      actor,
      { ...pending, action: 'payment', units: 1 },
      d.id,
    );
  }
  async price(
    d: PlanDto & {
      grace?: number;
      reminder?: number;
      promo?: number;
      promoDays?: number;
      today?: string;
    },
    actor: string,
  ) {
    if (
      (d.promo == null) !== (d.promoDays == null) ||
      (d.promo ?? 0) >= d.cents ||
      !!d.promo !== !!d.promoDays
    )
      throw new ConflictException('Revisa el descuento y su duración.');
    const result = await this.db.getPool().query(
      `WITH old AS (
          SELECT * FROM soma_plans WHERE code=$3 AND service<>'group' AND revision=$4 AND ($8::int IS NOT NULL OR promo<$2) AND ($10::text IS NULL OR $10=${today}::text) FOR UPDATE
        ), updated AS (
          UPDATE soma_plans p SET months=$1,cents=$2,grace=coalesce($5,o.grace),
            promo=coalesce($8,o.promo),promo_end=CASE WHEN $9::int IS NULL THEN o.promo_end WHEN $9=0 THEN NULL ELSE ${today}+$9-1 END,
            reminder=coalesce($6,o.reminder),revision=o.revision+1
          FROM old o WHERE p.code=o.code AND p.revision=o.revision RETURNING p.*
        )
        INSERT INTO soma_plan_changes(plan,revision,actor,before_terms,after_terms)
        SELECT u.code,u.revision,$7,to_jsonb(o),to_jsonb(u) FROM updated u JOIN old o USING(code)`,
      [
        d.months,
        d.cents,
        d.plan,
        d.revision,
        d.grace,
        d.reminder,
        actor,
        d.promo,
        d.promoDays,
        d.today,
      ],
    );
    if (!result.rowCount) throw stale();
    return { ok: true };
  }
  async record(actor: string, d: SubscriptionDto, renewal?: string) {
    if (
      (d.autoRenew || d.configureOnly) &&
      (d.action !== 'courtesy' || d.trial != null || renewal || d.webAction)
    )
      throw new ConflictException(
        'Solo las cortesías completas pueden renovarse sin cobro.',
      );
    if (d.webAction) return this.changeWeb(actor, d.target, d, false);
    const c = await this.db.getPool().connect();
    try {
      await c.query('BEGIN');
      const {
        rows: [plan],
      } = await c.query<{ service: string; grace: number }>(
        `SELECT service,grace FROM soma_plans WHERE code=$1 AND service<>'group' AND revision=$2 AND ($6::boolean OR (cents=$3 AND months=$4)) AND ${today}=$5 FOR SHARE`,
        [d.plan, d.revision, d.cents, d.months, d.today, !!renewal],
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
      const {
        rows: [proof],
      } = await c.query<{ id: string; grace: number; promo: number }>(
        'SELECT id,grace,promo FROM soma_renewals WHERE target=$1 AND service=$2 AND reviewed IS NULL FOR UPDATE',
        [d.target, plan.service],
      );
      if (
        renewal &&
        (proof?.id !== renewal ||
          (last && (last.plan !== d.plan || last.action === 'pause')))
      )
        throw stale();
      if (d.configureOnly) {
        if (
          proof ||
          typeof d.autoRenew !== 'boolean' ||
          d.reference ||
          d.discount ||
          d.reason
        )
          throw stale();
        const changed = await c.query(
          `
          UPDATE soma_service_events SET auto_renew=$3,renewal_actor=$4
          WHERE id=$1 AND target=$2 AND plan=$5 AND action='courtesy' AND trial IS NULL
            AND ends>${today} AND auto_renew<>$3`,
          [d.previous, d.target, d.autoRenew, actor, d.plan],
        );
        if (!changed.rowCount) throw stale();
        await c.query('COMMIT');
        return { ok: true };
      }
      const courtesy = d.action === 'courtesy';
      if (
        d.trial != null &&
        (!courtesy || last || ![7, 14, 30].includes(d.trial))
      )
        throw new ConflictException(
          'La prueba solo está disponible al iniciar un servicio.',
        );
      const grant = courtesy || d.action === 'payment';
      const discount = d.discount ?? 0;
      const reason = d.reason?.trim() || null;
      if (
        discount < 0 ||
        discount > d.cents ||
        (discount === d.cents) !== courtesy ||
        (discount > 0 && (!grant || !reason || renewal)) ||
        (discount === 0 && reason) ||
        (courtesy && d.reference.trim())
      )
        throw new ConflictException(
          'Revisa el descuento, el motivo y la referencia.',
        );
      if (!renewal && proof && (grant || plan.service === 'business'))
        throw new ConflictException(
          'Revisa el comprobante pendiente antes de registrar otro cobro.',
        );
      const active = last && last.ends > d.today;

      let reference: string | null = null;
      if (grant) {
        reference = courtesy ? null : d.reference.trim();
        if ((!courtesy && !reference) || !d.units)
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
        !last ||
        last.accessUntil <= d.today ||
        last.plan !== d.plan ||
        (last.action === 'pause') !== (d.action === 'resume')
      )
        throw stale();
      const starts = grant ? (active ? last.ends : d.today) : last.starts;
      const result = await c.query<{ id: string }>(
        `INSERT INTO soma_service_events(target,service,plan,action,starts,ends,cents,units,months,reference,actor,grace,discount,reason,trial,web_until,auto_renew,anchor_day)
 VALUES ($1,$2,$3,$4,$5,coalesce($6::date,$5::date+$15::int,($5::date+make_interval(months=>$9))::date),$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,CASE WHEN $17 THEN extract(day from $5::date)::int END) RETURNING id`,
        [
          d.target,
          plan.service,
          d.plan,
          d.action,
          starts,
          grant ? null : last.ends,
          grant ? d.cents - discount : last.cents,
          grant ? d.units : last.units,
          grant ? d.months : last.months,
          reference,
          actor,
          d.trial ? 0 : grant ? (proof?.grace ?? plan.grace) : last.grace,
          renewal ? proof?.promo : discount,
          renewal && proof?.promo ? 'Promoción de bienvenida' : reason,
          d.trial ?? null,
          d.plan === 'business' && last?.webUntil && last.webUntil > d.today
            ? last.webUntil
            : null,
          !!d.autoRenew,
        ],
      );
      if (renewal)
        await c.query(
          'UPDATE soma_renewals SET payment=$2,actor=$3,reviewed=now() WHERE id=$1',
          [renewal, result.rows[0].id, actor],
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
  private async changeWeb(
    actor: string,
    target: string,
    d: SubscriptionDto | RenewalDto | undefined,
    member: boolean,
    approval?: string,
  ) {
    const image =
      member && d?.webAction === 'upgrade' && 'proof' in d
        ? await proofImage(d.proof)
        : null;
    const c = await this.db.getPool().connect();
    try {
      await c.query('BEGIN');
      const rates = await c.query<BusinessRate>(
        "SELECT code,months,cents,revision FROM soma_plans WHERE service='business' ORDER BY code FOR SHARE",
      );
      const owner = await c.query<{ day: string }>(
        `SELECT ${today}::text AS day FROM users WHERE id=$1 AND closed_at IS NULL AND account_owner_id IS NULL AND NOT coalesce(is_soma,false) FOR UPDATE`,
        [target],
      );
      const day = owner.rows[0]?.day;
      if (!day) throw stale();
      const { rows: history } = await c.query<Event>(
        `SELECT ${fields} FROM soma_service_events WHERE target=$1 AND service='business' ORDER BY id DESC`,
        [target],
      );
      const last = history[0];
      const {
        rows: [pending],
      } = await c.query<{
        id: string;
        previous: string;
        cents: number;
        reference: string;
        end: string;
      }>(
        `SELECT id,previous,cents,reference,upgrade_end::text AS end FROM soma_renewals WHERE target=$1 AND service='business' AND reviewed IS NULL FOR UPDATE`,
        [target],
      );
      if (approval && last && last.ends <= day)
        throw new ConflictException(
          'El período venció. Verifica el pago con el cliente antes de rechazar el comprobante o registrar una renovación.',
        );
      if (!last || last.action === 'pause' || last.ends <= day) throw stale();
      let amount = 0,
        reference: string | null = null;
      const kind = approval ? 'upgrade' : d?.webAction;
      if (approval) {
        if (
          !pending ||
          pending.id !== approval ||
          pending.previous !== last.id ||
          pending.end !== last.ends ||
          last.plan !== 'business'
        )
          throw stale();
        amount = pending.cents;
        reference = pending.reference;
      } else {
        const q = webQuote(day, history, rates.rows);
        if (
          !d ||
          pending ||
          !q ||
          q.kind !== kind ||
          q.plan !== d.plan ||
          d.previous !== last.id ||
          d.today !== day ||
          q.revision !== d.revision ||
          q.renewal !== d.cents ||
          q.months !== d.months ||
          q.cents !== d.webAmount
        )
          throw stale();
        if (kind === 'upgrade') {
          amount = q.cents;
          reference = d.reference.trim();
          if (!reference)
            throw new ConflictException('Indica la referencia del pago.');
          const duplicate = await c.query(
            'SELECT 1 FROM soma_service_events WHERE lower(reference)=lower($1) UNION ALL SELECT 1 FROM soma_renewals WHERE reviewed IS NULL AND lower(reference)=lower($1)',
            [reference],
          );
          if (duplicate.rowCount)
            throw new ConflictException('Ese comprobante ya está registrado.');
          if (member) {
            if (!image) throw new ConflictException('Adjunta el comprobante.');
            const config = await c.query(
              "SELECT 1 FROM soma_payment_instructions WHERE revision=$1 AND instructions<>'' FOR SHARE",
              ['instructionRevision' in d ? d.instructionRevision : null],
            );
            if (!config.rowCount) throw stale();
            await c.query(
              `INSERT INTO soma_renewals(target,plan,service,previous,cents,months,grace,reference,proof,upgrade_end) VALUES($1,'web','business',$2,$3,$4,$5,$6,$7,$8)`,
              [
                target,
                last.id,
                amount,
                last.months,
                last.grace,
                reference,
                image,
                last.ends,
              ],
            );
            await c.query('COMMIT');
            return { ok: true };
          }
        }
      }
      const upgrade = kind === 'upgrade';
      const result = await c.query<{ id: string }>(
        `INSERT INTO soma_service_events(target,service,plan,action,starts,ends,cents,units,months,reference,actor,grace,web_change,web_until)
 VALUES($1,'business',$2,$3,$4,$5,$6,1,$7,$8,$9,$10,$11,$12) RETURNING id`,
        [
          target,
          kind === 'cancel' ? 'business' : 'web',
          upgrade ? 'payment' : 'change',
          upgrade ? day : last.starts,
          last.ends,
          upgrade ? amount : last.cents,
          last.months,
          reference,
          actor,
          last.grace,
          kind,
          kind === 'cancel' ? last.ends : null,
        ],
      );
      if (approval)
        await c.query(
          'UPDATE soma_renewals SET payment=$2,actor=$3,reviewed=now() WHERE id=$1',
          [approval, result.rows[0].id, actor],
        );
      await c.query('COMMIT');
      return { ok: true };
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
