import { ForbiddenException } from '@nestjs/common';
import type { AuthUser } from './decorators/current-user.decorator';

interface Queryable {
    query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * ¿Puede quien pide leer los datos de `targetUserId`? El admin, la propia persona o el dueño
 * de una cuenta adicional (docs/cuenta-adicional.md): la cuenta adicional no inicia sesión,
 * su dueño la ve desde su propio panel.
 */
export async function canReadMemberAccount(db: Queryable, currentUser: AuthUser, targetUserId: string): Promise<boolean> {
    if (currentUser.role === 'admin' || currentUser.sub === targetUserId) return true;
    if (!UUID.test(targetUserId) || !UUID.test(String(currentUser.sub))) return false;
    const res = await db.query('SELECT 1 FROM users WHERE id = $1 AND account_owner_id = $2', [targetUserId, currentUser.sub]);
    return res.rows.length > 0;
}

export async function assertCanReadMemberAccount(db: Queryable, currentUser: AuthUser, targetUserId: string): Promise<void> {
    if (!await canReadMemberAccount(db, currentUser, targetUserId)) {
        throw new ForbiddenException('No puedes acceder a los datos de otro usuario');
    }
}

/**
 * Para los «mine» del socio: la persona de la sesión, o su cuenta adicional si la pide con
 * `?cuenta=<id>`. Nunca otra.
 */
export async function memberAccountId(db: Queryable, currentUser: AuthUser, account?: string | null): Promise<string> {
    if (!account || account === currentUser.sub) return currentUser.sub;
    await assertCanReadMemberAccount(db, currentUser, account);
    return account;
}

// Una responsabilidad pertenece exclusivamente a un grupo. Nunca habilita escrituras.
export async function groupReaderId(db: Queryable, user: AuthUser, group: string, account?: string | null) {
    if (!account || account === user.sub) return user.sub;
    if (UUID.test(account) && UUID.test(user.sub) && UUID.test(group)) {
        const result = await db.query(
            `SELECT 1 FROM group_members dependent
             JOIN group_members head ON head.group_id = dependent.group_id AND head.user_id = dependent.family_head_id
             WHERE dependent.group_id = $1 AND dependent.user_id = $2 AND head.user_id = $3
               AND COALESCE(head.status, 'active') = 'active'`,
            [group, account, user.sub],
        );
        if (result.rows.length) return account;
    }
    return memberAccountId(db, user, account);
}

// Igual que groupReaderId, para rutas que reciben el grupo por slug o id (panel web).
export async function groupReaderIdBySlug(db: Queryable, user: AuthUser, slugOrId: string, account?: string | null) {
    if (!account || account === user.sub) return user.sub;
    const group = await db.query(`SELECT id FROM savings_groups WHERE id::text = $1 OR slug = $1 LIMIT 1`, [slugOrId]);
    const id = (group.rows[0] as { id?: string } | undefined)?.id;
    return groupReaderId(db, user, id ?? slugOrId, account);
}
