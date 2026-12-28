import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder) {
  pgm.sql(`
    CREATE TABLE businesses (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      owner_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      name text NOT NULL
    );
    CREATE TABLE business_offers (
      business_id uuid REFERENCES businesses ON DELETE CASCADE NOT NULL,
      id uuid DEFAULT gen_random_uuid(),
      name text NOT NULL, supplier text NOT NULL,
      unit text NOT NULL CHECK (unit IN ('g','ml','u')),
      size int NOT NULL CHECK (size > 0), cents int NOT NULL CHECK (cents > 0),
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (business_id,id)
    );
    CREATE TABLE business_recipes (
      business_id uuid REFERENCES businesses ON DELETE CASCADE NOT NULL,
      id uuid DEFAULT gen_random_uuid(), name text NOT NULL,
      portions int NOT NULL CHECK (portions > 0),
      active int NOT NULL, waiting int NOT NULL, hourly int NOT NULL, extras int NOT NULL,
      steps text NOT NULL, ingredients jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (business_id,id)
    );
    CREATE TABLE business_products (
      business_id uuid REFERENCES businesses ON DELETE CASCADE NOT NULL,
      id uuid DEFAULT gen_random_uuid(), name text NOT NULL,
      recipe uuid, portions int NOT NULL CHECK (portions > 0),
      packaging int NOT NULL, price int NOT NULL, photo bytea,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (business_id,id),
      FOREIGN KEY (business_id,recipe) REFERENCES business_recipes
    );
    CREATE TABLE business_quotes (
      business_id uuid NOT NULL REFERENCES businesses ON DELETE CASCADE,
      id uuid DEFAULT gen_random_uuid(), product uuid NOT NULL,
      snapshot jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (business_id,id),
      FOREIGN KEY (business_id,product) REFERENCES business_products
    );
    CREATE INDEX business_quotes_history ON business_quotes(business_id,created_at DESC);
  `);
}

export function down(pgm: MigrationBuilder) {
  pgm.sql(
    'DROP TABLE business_quotes, business_products, business_recipes, business_offers, businesses',
  );
}
