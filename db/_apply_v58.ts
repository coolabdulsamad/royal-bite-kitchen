// THROWAWAY (v58): apply migration 0029 — bot payments (payment_receipts,
// payment_intents channel/instagram_sid), staff NIN, orders.rider_speed.
// Run once: npx tsx db/_apply_v58.ts
// Prod: DB_SSL=true DATABASE_URL="mysql://..." npx tsx db/_apply_v58.ts
import { readFileSync } from "node:fs";
import mysql from "mysql2/promise";
import "dotenv/config";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL missing");

const sql = readFileSync("db/migrations/0029_bot_payments_nin_speed.sql", "utf8")
  .split("--> statement-breakpoint")
  .map((s) => s.trim())
  .filter(Boolean);

const conn = await mysql.createConnection({
  uri: url,
  multipleStatements: false,
  ...(process.env.DB_SSL === "true" ? { ssl: { rejectUnauthorized: false } } : {}),
});

for (const stmt of sql) {
  try {
    const [res] = await conn.query(stmt);
    console.log("OK:", stmt.slice(0, 70).replace(/\n/g, " "), (res as any)?.affectedRows ?? "");
  } catch (e: any) {
    const m = String(e.message);
    if (
      m.includes("already exists") ||
      m.includes("Duplicate") ||
      m.includes("Duplicate column") ||
      m.includes("Duplicate key")
    )
      console.log("SKIP (exists):", stmt.slice(0, 60).replace(/\n/g, " "));
    else throw e;
  }
}

const [nin] = await conn.query("SHOW COLUMNS FROM users LIKE 'nin'");
console.log("users.nin:", (nin as any[]).length === 1);
const [oCols] = await conn.query("SHOW COLUMNS FROM orders");
console.log(
  "orders new columns:",
  (oCols as any[]).map((c) => c.Field).filter((f) => ["payment_method", "rider_speed"].includes(f)),
);
const [piCols] = await conn.query("SHOW COLUMNS FROM payment_intents");
console.log(
  "payment_intents new columns:",
  (piCols as any[]).map((c) => c.Field).filter((f) => ["channel", "instagram_sid"].includes(f)),
);
const [pr] = await conn.query("SHOW TABLES LIKE 'payment_receipts'");
console.log("payment_receipts table:", (pr as any[]).length === 1);

await conn.end();
console.log("DONE v58 migration");
