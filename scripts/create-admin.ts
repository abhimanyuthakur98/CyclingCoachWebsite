import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");
const { db } = await import("../lib/db");
const { hashPassword } = await import("../lib/password");
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (
  !email ||
  !/^\S+@\S+\.\S+$/.test(email) ||
  !password ||
  password.length < 12
)
  throw new Error(
    "Set a valid ADMIN_EMAIL and ADMIN_PASSWORD of at least 12 characters.",
  );
await db
  .prepare(
    "INSERT INTO users(name,email,password,role) VALUES(?,?,?,'admin') ON CONFLICT(email) DO UPDATE SET password=excluded.password,role='admin'",
  )
  .run("Ashish Sherpa", email, await hashPassword(password));
console.log("Coach account ready.");
await db.close();
