import { Injectable, ForbiddenException } from '@nestjs/common';
import { roundMoney } from '../common/money';
import { DatabaseService } from '../database.service';
import { TimeService } from '../time/time.service';
import { adminFeePayoutsOut } from './admin-fee-advances';
import { readResults } from './group-results';
import { loadGroupCash, rowsOf } from './group-cash';

@Injectable()
export class GroupResultsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly time: TimeService,
  ) {}
  async summary(id: string, userId: string | null) {
    const db = await this.db.getClient();
    try {
      await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const [group] = rowsOf<{ cycle_year: number; capital_books: boolean }>(
        await db.query(
          `SELECT cycle_year, capital_books FROM savings_groups WHERE id=$1 AND
         ($2::uuid IS NULL OR EXISTS (SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2))`,
          [id, userId ?? null],
        ),
      );
      if (!group) throw new ForbiddenException('Grupo no disponible.');
      const { capitalDifference, ...summary } = await readResults(
        db,
        id,
        group.cycle_year,
      );
      let audit;
      if (userId === null) {
        // loadGroupCash permite lecturas paralelas sobre un pool. Esta instantánea usa un único cliente.
        let queue = Promise.resolve();
        const cash = await loadGroupCash(
          {
            query(sql, params) {
              const result = queue.then(() => db.query(sql, params));
              queue = result.then(
                () => undefined,
                () => undefined,
              );
              return result;
            },
          },
          id,
        );
        const payouts = await adminFeePayoutsOut(db, id, 'infinity');
        const [allocation] = rowsOf<{ allocated: string; management: string }>(
          await db.query(
            `SELECT coalesce((SELECT sum(a.amount) FROM voucher_allocations a JOIN charges c ON c.id=a.charge_id WHERE c.group_id=$1),0)::text allocated,
          coalesce((SELECT sum(paid_amount) FROM charges WHERE group_id=$1 AND type='adminFee'),0)::text management`,
            [id],
          ),
        );
        // El informe físico cuenta comprobantes completos y descuenta las entregas de gestión.
        // El capital para préstamos parte de asignaciones sin gestión y descuenta adelantos.
        const physical = roundMoney(
          cash.cash -
            cash.totalCollected +
            summary.sources.vouchers +
            cash.adminFeeAdvances -
            payouts.allTime,
        );
        audit = {
          capitalDifference,
          physical,
          payouts: payouts.allTime,
          management: Number(allocation.management),
          unallocated: roundMoney(
            summary.sources.vouchers - Number(allocation.allocated),
          ),
          cash: Object.fromEntries(
            Object.entries(cash).map(([key, value]) => [
              key,
              roundMoney(Number(value)),
            ]),
          ),
        };
      }
      await db.query('COMMIT');
      return {
        ...summary,
        books: group.capital_books,
        asOf: this.time.now().toISOString(),
        audit,
      };
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    } finally {
      db.release();
    }
  }
}
