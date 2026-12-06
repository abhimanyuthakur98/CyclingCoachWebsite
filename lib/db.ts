import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { Plan, User } from "./types";
const dir = process.env.DATA_DIR || "data";
mkdirSync(dir, { recursive: true });
const globalDb = globalThis as unknown as { coachingDb?: DatabaseSync };
export const db =
  globalDb.coachingDb ?? new DatabaseSync(path.join(dir, "coaching.sqlite"));
// Next.js build workers can initialize the same database concurrently.
db.exec("PRAGMA busy_timeout=10000;");
db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,password TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'rider',goals TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER REFERENCES users(id),expires INTEGER);
CREATE TABLE IF NOT EXISTS plans(id INTEGER PRIMARY KEY,name TEXT,description TEXT,price INTEGER,period TEXT,features TEXT,offer TEXT,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS requests(id INTEGER PRIMARY KEY,user_id INTEGER REFERENCES users(id),plan_id INTEGER REFERENCES plans(id),status TEXT DEFAULT 'Pending',created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,user_id INTEGER REFERENCES users(id),sender_id INTEGER REFERENCES users(id),body TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);`);

globalDb.coachingDb = db;
db.exec("BEGIN IMMEDIATE");
try {
  if (!db.prepare("SELECT id FROM plans LIMIT 1").get()) {
    const insert = db.prepare(
      "INSERT INTO plans(name,description,price,period,features,offer) VALUES(?,?,?,?,?,?)",
    );
    insert.run(
      "Foundation",
      "Find your rhythm. Build a consistent riding habit with a clear direction.",
      2499,
      "month",
      JSON.stringify([
        "Personalized training structure",
        "Monthly progress check-in",
        "Direct coach messaging",
      ]),
      "Sample package",
    );
    insert.run(
      "Performance",
      "Train with purpose. Bring structure to your next breakthrough.",
      4499,
      "month",
      JSON.stringify([
        "Personalized training structure",
        "Weekly progress check-ins",
        "Training adjustments",
        "Event preparation guidance",
      ]),
      "Sample package",
    );
    insert.run(
      "Race Ready",
      "Turn an ambitious goal into a focused preparation plan.",
      6999,
      "month",
      JSON.stringify([
        "Event-focused training structure",
        "Weekly progress check-ins",
        "Pacing and race preparation",
        "Priority coach messaging",
      ]),
      "Sample package",
    );
  }
  db.exec("COMMIT");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}

db.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires);
CREATE INDEX IF NOT EXISTS idx_requests_user ON requests(user_id,plan_id,status);
CREATE INDEX IF NOT EXISTS idx_messages_thread ON messages(user_id,id);
CREATE TABLE IF NOT EXISTS login_attempts(key TEXT PRIMARY KEY,count INTEGER,expires INTEGER);`);
export function getPlans(includeHidden = false): Plan[] {
  return db
    .prepare(
      includeHidden
        ? "SELECT * FROM plans"
        : "SELECT * FROM plans WHERE active=1",
    )
    .all()
    .map((row) => ({
      ...row,
      features: JSON.parse(String(row.features)),
    })) as unknown as Plan[];
}
export function getUser(token?: string): User | null {
  if (!token) return null;
  const row = db
    .prepare(
      "SELECT users.id,name,email,role,goals FROM users JOIN sessions ON users.id=sessions.user_id WHERE token=? AND expires>?",
    )
    .get(token, Date.now());
  // node:sqlite returns null-prototype rows; React Server Components require plain objects.
  return row ? ({ ...row } as unknown as User) : null;
}
