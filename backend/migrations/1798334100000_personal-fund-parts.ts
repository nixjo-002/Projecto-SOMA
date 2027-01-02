import { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    CREATE TABLE personal_fund_parts (
      transaction_id uuid NOT NULL REFERENCES personal_transactions(id) ON DELETE CASCADE,
      group_id uuid NOT NULL REFERENCES savings_groups(id),
      amount numeric(14,2) NOT NULL CHECK (amount > 0),
      PRIMARY KEY (transaction_id, group_id)
    );
    INSERT INTO personal_fund_parts (transaction_id, group_id, amount)
      SELECT id, soma_fund_group_id, amount FROM personal_transactions
      WHERE soma_fund_group_id IS NOT NULL;
  `);
}
