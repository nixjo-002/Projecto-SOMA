import { assertPlannedOnInRange } from './personal-plans.service';
// Lo apartado puede estar en el banco o en efectivo: el dinero libre cuenta los dos (docs/efectivo.md).
import { cashOpeningSql } from './personal-cash';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { fromCents, toCents } from '../common/money';
import { ecuadorYMD } from '../notifications/fine-utils';
import { GoalDebtDto, PersonalGoalDto, PersonalGoalMovementDto } from './dto/personal.dto';
import { goalPlan } from './personal-goals';
import { rowsOf } from '../capital/group-cash';

interface GoalRow { id: string; name: string; target_amount: string; target_on: string | Date | null; saved: string; movements: unknown[] }
type IdRow = { id: string };

function ecuadorDateKey(now = new Date()): string {
    const ec = ecuadorYMD(now);
    return `${ec.y}-${String(ec.m + 1).padStart(2, '0')}-${String(ec.day).padStart(2, '0')}`;
}

const usd = (cents: number) => new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(cents / 100);

const dateKey = (value: string | Date | null) => (value == null ? null : value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10));

type Queryable = { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[]; rowCount: number | null }> };

// Cada serie mantiene una sola fecha activa. Al pagar se libera la reserva
// del vencimiento anterior y se aparta la siguiente, si corresponde.
async function debtCents(db: Queryable, userId: string) {
    const result = await db.query(`SELECT
        COALESCE((SELECT SUM(amount) FROM personal_plans WHERE user_id = $1 AND kind = 'expense' AND status = 'planned'), 0)
      + COALESCE((SELECT SUM(amount) FROM personal_obligations WHERE user_id = $1 AND kind = 'expense' AND is_active), 0) AS pending`, [userId]);
    return toCents(rowsOf<{ pending: string }>(result)[0].pending);
}

export function availableMoney(balance: number, saved: number, debt: number) {
    const free = toCents(balance) - saved - debt;
    return { totalSaved: fromCents(saved), reservedDebt: fromCents(debt), free: fromCents(free), shortfall: fromCents(Math.max(0, -free)) };
}

/**
 * Metas de ahorro. Apartar dinero para una meta no lo mueve de la cuenta: sigue en el saldo personal
 * (y sigue ganando interés), solo queda reservado. Por eso nunca se puede apartar más de lo que hay:
 * Σ lo apartado en todas las metas activas ≤ saldo personal de hoy. Lo apartado se recalcula siempre
 * de los movimientos de cada meta; no se guarda.
 */
@Injectable()
export class PersonalGoalsService {
    constructor(private readonly db: DatabaseService) {}

    /** Metas activas con su avance y sus últimos movimientos, más el total apartado. */
    async listForDashboard(userId: string, personalBalance: number) {
        const today = ecuadorDateKey();
        const goals = await this.db.query(`SELECT g.id, g.name, g.target_amount, g.target_on, g.created_at,
                COALESCE(SUM(CASE WHEN m.kind = 'deposit' THEN m.amount ELSE -m.amount END), 0) AS saved,
                COALESCE(json_agg(json_build_object('id', m.id, 'kind', m.kind, 'amount', m.amount, 'moved_on', to_char(m.moved_on, 'YYYY-MM-DD'), 'note', m.note) ORDER BY m.created_at DESC) FILTER (WHERE m.id IS NOT NULL), '[]') AS movements
            FROM personal_goals g LEFT JOIN personal_goal_movements m ON m.goal_id = g.id
            WHERE g.user_id = $1 AND g.status = 'active'
            GROUP BY g.id ORDER BY g.target_on NULLS LAST, g.created_at`, [userId]);
        let savedCents = 0;
        const rows = rowsOf<GoalRow>(goals).map((goal) => {
            savedCents += toCents(goal.saved);
            return {
                id: goal.id,
                name: goal.name,
                target_amount: goal.target_amount,
                target_on: dateKey(goal.target_on),
                movements: goal.movements.slice(0, 6),
                plan: goalPlan({ target: goal.target_amount, saved: goal.saved, targetOn: dateKey(goal.target_on), today }),
            };
        });
        return { goals: rows, ...availableMoney(personalBalance, savedCents, await debtCents(this.db, userId)) };
    }

    async create(userId: string, dto: PersonalGoalDto, actor: string) {
        this.assertTargetDate(dto.targetOn);
        const initial = toCents(dto.initialAmount ?? 0);
        if (initial > toCents(dto.targetAmount)) throw new BadRequestException('El apartado inicial supera el monto de la meta.');
        const client = await this.db.getClient();
        try {
            await client.query('BEGIN');
            await this.assertProfile(client, userId);
            const result = await client.query(`INSERT INTO personal_goals (user_id, name, target_amount, target_on, created_by, updated_by)
                VALUES ($1, $2, $3, $4, $5, $5) RETURNING id`, [userId, dto.name.trim(), dto.targetAmount, dto.targetOn || null, actor]);
            const goal = rowsOf<IdRow>(result)[0];
            if (initial > 0) await this.recordMove(client, userId, goal.id, { kind: 'deposit', amount: fromCents(initial) }, actor);
            await client.query('COMMIT');
            return goal;
        } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
    }

    async update(userId: string, goalId: string, dto: PersonalGoalDto, actor: string) {
        this.assertTargetDate(dto.targetOn);
        const result = await this.db.query(`UPDATE personal_goals SET name = $3, target_amount = $4, target_on = $5, updated_by = $6, updated_at = NOW()
            WHERE id = $1 AND user_id = $2 AND status = 'active' RETURNING id`, [goalId, userId, dto.name.trim(), dto.targetAmount, dto.targetOn || null, actor]);
        if (!result.rowCount) throw new NotFoundException('La meta no existe o ya fue archivada');
        return rowsOf<IdRow>(result)[0];
    }

    /**
     * Aparta o saca dinero de una meta. Bloquea el perfil para que dos aportes simultáneos no aparten
     * entre ambos más de lo que hay.
     */
    async move(userId: string, goalId: string, dto: PersonalGoalMovementDto, actor: string) {
        const client = await this.db.getClient();
        try {
            await client.query('BEGIN');
            const movement = await this.recordMove(client, userId, goalId, dto, actor);
            await client.query('COMMIT');
            return movement;
        } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
    }

    private async recordMove(client: Queryable, userId: string, goalId: string, dto: PersonalGoalMovementDto, actor: string) {
        const profile = await client.query(`SELECT p.opening_balance + ${cashOpeningSql('p')} AS opening_balance FROM personal_profiles p WHERE p.user_id = $1 AND p.is_active FOR UPDATE`, [userId]);
        if (!profile.rowCount) throw new NotFoundException('La gestión personal no está habilitada para este usuario');
        const goal = await client.query(`SELECT id FROM personal_goals WHERE id = $1 AND user_id = $2 AND status = 'active' FOR UPDATE`, [goalId, userId]);
        if (!goal.rowCount) throw new NotFoundException('La meta no existe o ya fue archivada');
        const amountCents = toCents(dto.amount);
        const saved = await this.savedCents(client, userId);
        const goalSaved = saved.byGoal.get(goalId) ?? 0;
        if (dto.kind === 'withdrawal') {
            if (amountCents > goalSaved) throw new BadRequestException(`Esta meta solo tiene ${usd(goalSaved)} apartados`);
        } else {
            const balanceCents = await this.personalBalanceCents(client, userId, rowsOf<{ opening_balance: string }>(profile)[0].opening_balance);
            const freeCents = balanceCents - saved.total - await debtCents(client, userId);
            if (amountCents > freeCents) throw new BadRequestException(`No alcanza: tu dinero libre es ${usd(Math.max(0, freeCents))}. Lo apartado no puede ser más de lo que tienes.`);
        }
        const result = await client.query(`INSERT INTO personal_goal_movements (goal_id, user_id, kind, amount, moved_on, note, created_by)
            VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`, [goalId, userId, dto.kind, fromCents(amountCents), ecuadorDateKey(), dto.note?.trim() || null, actor]);
        return rowsOf<IdRow>(result)[0];
    }

    async convertToDebt(userId: string, goalId: string, dto: GoalDebtDto, actor: string) {
        assertPlannedOnInRange(dto.dueOn);
        return this.closeGoal(userId, goalId, actor, dto);
    }

    async archive(userId: string, goalId: string, actor: string) {
        return this.closeGoal(userId, goalId, actor);
    }

    // El retiro de la reserva y la creación de la deuda se confirman juntos.
    // No hay salida bancaria hasta que el usuario registre un pago.
    private async closeGoal(userId: string, goalId: string, actor: string, debt?: GoalDebtDto) {
        const client = await this.db.getClient();
        try {
            await client.query('BEGIN');
            const profile = await client.query('SELECT user_id FROM personal_profiles WHERE user_id = $1 AND is_active FOR UPDATE', [userId]);
            if (!profile.rowCount) throw new NotFoundException('Perfil personal inactivo');
            const goal = await client.query<{name: string; target_amount: string}>(`SELECT name, target_amount FROM personal_goals
                WHERE id = $1 AND user_id = $2 AND status = 'active' FOR UPDATE`, [goalId, userId]);
            if (!goal.rowCount) throw new NotFoundException('La meta ya no está activa. Actualiza la agenda.');
            const saved = await this.savedCents(client, userId);
            const goalSaved = saved.byGoal.get(goalId) ?? 0;
            let planId: string | undefined;
            if (debt) {
                const { name, target_amount } = goal.rows[0];
                if (toCents(target_amount) !== toCents(debt.expectedTarget) || goalSaved !== toCents(debt.expectedSaved)) {
                    throw new BadRequestException('La meta cambió. Actualiza la agenda antes de convertirla.');
                }
                const due = debt.dueOn.slice(0, 10);
                if (debt.planId) {
                    const existing = await client.query(`SELECT id FROM personal_plans WHERE id = $1 AND user_id = $2
                        AND kind = 'expense' AND status = 'planned' AND amount = $3 AND planned_on = $4 FOR UPDATE`,
                        [debt.planId, userId, target_amount, due]);
                    if (!existing.rowCount) throw new BadRequestException('El pago seleccionado cambió. Actualiza la agenda.');
                    planId = debt.planId;
                } else {
                    const plan = await client.query<IdRow>(`INSERT INTO personal_plans
                        (user_id, kind, amount, planned_on, description, created_by, updated_by)
                        VALUES ($1, 'expense', $2, $3, $4, $5, $5) RETURNING id`, [userId, target_amount, due, name, actor]);
                    planId = plan.rows[0].id;
                }
            }
            if (goalSaved > 0) {
                await client.query(`INSERT INTO personal_goal_movements (goal_id, user_id, kind, amount, moved_on, note, created_by)
                    VALUES ($1, $2, 'withdrawal', $3, $4, $5, $6)`, [goalId, userId, fromCents(goalSaved), ecuadorDateKey(),
                    planId ? `Meta convertida en deuda · ${planId}` : 'Meta archivada: el dinero queda libre', actor]);
            }
            await client.query(`UPDATE personal_goals SET status = 'archived', archived_at = NOW(), archived_by = $3, updated_at = NOW() WHERE id = $1 AND user_id = $2`, [goalId, userId, actor]);
            await client.query('COMMIT');
            return planId ? { id: goalId, planId } : { id: goalId, released: fromCents(goalSaved) };
        } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
    }

    private async assertProfile(db: Queryable, userId: string) {
        const profile = await db.query('SELECT 1 FROM personal_profiles WHERE user_id = $1 AND is_active', [userId]);
        if (!profile.rowCount) throw new NotFoundException('La gestión personal no está habilitada para este usuario');
    }

    private assertTargetDate(targetOn?: string) {
        if (targetOn && targetOn.slice(0, 10) < ecuadorDateKey()) throw new BadRequestException('La fecha de la meta no puede estar en el pasado');
    }

    /** Saldo personal de hoy (mismo cálculo que el resumen: banco + efectivo), en centavos. */
    private async personalBalanceCents(db: Queryable, userId: string, opening: string | number) {
        const total = await db.query(`SELECT COALESCE(SUM(CASE WHEN kind = 'income' THEN amount ELSE -amount END), 0) AS net FROM personal_transactions
            WHERE user_id = $1 AND voided_at IS NULL AND occurred_on <= (CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date`, [userId]);
        return toCents(opening) + toCents(rowsOf<{ net: string }>(total)[0].net);
    }

    /** Lo apartado por meta activa y el total, en centavos. */
    private async savedCents(db: Queryable, userId: string) {
        const rows = await db.query(`SELECT m.goal_id, SUM(CASE WHEN m.kind = 'deposit' THEN m.amount ELSE -m.amount END) AS saved
            FROM personal_goal_movements m JOIN personal_goals g ON g.id = m.goal_id AND g.status = 'active'
            WHERE m.user_id = $1 GROUP BY m.goal_id`, [userId]);
        const byGoal = new Map<string, number>(rowsOf<{ goal_id: string; saved: string }>(rows).map((row) => [row.goal_id, toCents(row.saved)]));
        return { byGoal, total: [...byGoal.values()].reduce((sum, cents) => sum + cents, 0) };
    }
}
