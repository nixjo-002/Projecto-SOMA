import { MigrationBuilder } from 'node-pg-migrate';

export async function up(pgm: MigrationBuilder): Promise<void> {
    // La clave sobrevive a una anulación para impedir que una petición tardía recree el pago.
    pgm.sql(`
        CREATE TABLE mobile_payment_attempts (
            group_id uuid NOT NULL REFERENCES savings_groups(id) ON DELETE CASCADE,
            member_id uuid NOT NULL,
            attempt_id uuid NOT NULL,
            voucher_id uuid,
            created_at timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (group_id, attempt_id)
        )
    `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.sql('DROP TABLE mobile_payment_attempts');
}
