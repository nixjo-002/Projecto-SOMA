import { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE personal_transactions
      ADD COLUMN soma_fund_group_id uuid REFERENCES savings_groups(id),
      ADD CONSTRAINT personal_fund_income_bank CHECK (
        soma_fund_group_id IS NULL OR
        (kind = 'income' AND account = 'bank' AND transfer_id IS NULL AND request_id IS NOT NULL)
      );
    CREATE INDEX personal_fund_income_user ON personal_transactions(user_id, soma_fund_group_id)
      WHERE soma_fund_group_id IS NOT NULL AND voided_at IS NULL;
  `);
}
