import { pgTable, text, jsonb, timestamp } from "drizzle-orm/pg-core";

/** C1 module-owned registry of banks. Global-ready via the country column. */
export const c1Banks = pgTable("c1_banks", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  country: text("country").notNull().default("IN"),
  logo: text("logo"),
  ifscPrefix: text("ifsc_prefix"),
  /** Card types the swarm should audit for this bank. */
  cardTypes: jsonb("card_types").$type<string[]>().notNull(),
  source: text("source").notNull().default("seed"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const C1_DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS c1_banks (
    id text PRIMARY KEY,
    name text NOT NULL,
    country text NOT NULL DEFAULT 'IN',
    logo text,
    ifsc_prefix text,
    card_types jsonb NOT NULL,
    source text NOT NULL DEFAULT 'seed',
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
];
