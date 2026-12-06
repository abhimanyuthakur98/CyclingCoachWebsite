import type { Client, InValue, Transaction } from "@libsql/client";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Plan, User } from "./types";
import { samplePlans } from "./sample-plans";
import { schema } from "./schema";

export class DatabaseUnavailableError extends Error {
  constructor() {
    super(
      "Accounts and coaching requests are temporarily unavailable. Please try again later.",
    );
  }
}
export function databaseConfigured() {
  if (process.env.TURSO_DATABASE_URL?.trim())
    return !!process.env.TURSO_AUTH_TOKEN?.trim();
  return !process.env.VERCEL;
}
type Executor = Pick<Client, "execute" | "executeMultiple">;
function statements(executor: () => Promise<Executor>) {
  return {
    prepare(sql: string) {
      const execute = async (args: InValue[]) =>
        (await executor()).execute({ sql, args });
      return {
        async all(...args: InValue[]) {
          return (await execute(args)).rows.map((row) => ({ ...row }));
        },
        async get(...args: InValue[]) {
          const row = (await execute(args)).rows[0];
          return row ? { ...row } : undefined;
        },
        async run(...args: InValue[]) {
          const result = await execute(args);
          return {
            changes: result.rowsAffected,
            lastInsertRowid: result.lastInsertRowid,
          };
        },
      };
    },
    async exec(sql: string) {
      await (await executor()).executeMultiple(sql);
    },
  };
}
async function connect(): Promise<Client> {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  if (url) {
    if (!/^(libsql|https):\/\//.test(url))
      throw new Error("TURSO_DATABASE_URL must use libsql:// or https://.");
    if (!process.env.TURSO_AUTH_TOKEN)
      throw new Error("TURSO_AUTH_TOKEN is required for the hosted database.");
    const { createClient } = await import("@libsql/client/web");
    return createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  }
  // Never create a local or temporary database in a Vercel function.
  if (process.env.VERCEL) throw new DatabaseUnavailableError();
  const dir = path.resolve(
    /* turbopackIgnore: true */ process.env.DATA_DIR || "data",
  );
  mkdirSync(dir, { recursive: true });
  const { createClient } = await import("@libsql/client");
  const client = createClient({
    url: pathToFileURL(path.join(dir, "coaching.sqlite")).href,
    timeout: 10000,
  });
  await client.execute("PRAGMA journal_mode=WAL");
  await client.execute("PRAGMA foreign_keys=ON");
  return client;
}
async function initialize() {
  const client = await connect();
  let tx: Transaction | undefined;
  try {
    tx = await client.transaction("write");
    await tx.executeMultiple(schema);
    if (!(await tx.execute("SELECT id FROM plans LIMIT 1")).rows.length) {
      for (const plan of samplePlans) {
        await tx.execute({
          sql: "INSERT INTO plans(name,description,price,period,features,offer,active) VALUES(?,?,?,?,?,?,?)",
          args: [
            plan.name,
            plan.description,
            plan.price,
            plan.period,
            JSON.stringify(plan.features),
            plan.offer,
            plan.active,
          ],
        });
      }
    }
    await tx.commit();
    return client;
  } catch (error) {
    if (tx && !tx.closed) await tx.rollback();
    client.close();
    throw error;
  } finally {
    tx?.close();
  }
}
const globalDb = globalThis as unknown as { coachingClient?: Promise<Client> };
function getClient() {
  return (globalDb.coachingClient ??= initialize().catch((error) => {
    globalDb.coachingClient = undefined;
    throw error;
  }));
}
export const db = {
  ...statements(getClient),
  async transaction<T>(
    work: (tx: ReturnType<typeof statements>) => Promise<T>,
  ): Promise<T> {
    const tx = await (await getClient()).transaction("write");
    try {
      const value = await work(statements(async () => tx));
      await tx.commit();
      return value;
    } catch (error) {
      if (!tx.closed) await tx.rollback();
      throw error;
    } finally {
      tx.close();
    }
  },
  async close() {
    const pending = globalDb.coachingClient;
    globalDb.coachingClient = undefined;
    if (pending) (await pending).close();
  },
};
export async function getPlans(includeHidden = false): Promise<Plan[]> {
  if (!databaseConfigured()) return structuredClone(samplePlans);
  return (
    await db
      .prepare(
        includeHidden
          ? "SELECT * FROM plans"
          : "SELECT * FROM plans WHERE active=1",
      )
      .all()
  ).map((row) => ({
    ...row,
    features: JSON.parse(String(row.features)),
  })) as unknown as Plan[];
}
export async function getUser(token?: string): Promise<User | null> {
  if (!token || !databaseConfigured()) return null;
  const row = await db
    .prepare(
      "SELECT users.id,name,email,role,goals FROM users JOIN sessions ON users.id=sessions.user_id WHERE token=? AND expires>?",
    )
    .get(token, Date.now());
  return row ? (row as unknown as User) : null;
}
