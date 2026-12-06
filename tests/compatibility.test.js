import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { scryptSync } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

test("existing SQLite users, password hashes, sessions and custom plans survive modernization", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "sherpa-legacy-"));
  try {
    const db = new DatabaseSync(path.join(dir, "coaching.sqlite"));
    db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,password TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'rider',goals TEXT DEFAULT '');
  CREATE TABLE sessions(token TEXT PRIMARY KEY,user_id INTEGER REFERENCES users(id),expires INTEGER);
  CREATE TABLE plans(id INTEGER PRIMARY KEY,name TEXT,description TEXT,price INTEGER,period TEXT,features TEXT,offer TEXT,active INTEGER DEFAULT 1);`);
    const salt = "1234567890abcdef1234567890abcdef";
    db.prepare("INSERT INTO users VALUES(7,?,?,?,?,?)").run(
      "Existing Rider",
      "existing@example.com",
      salt + ":" + scryptSync("legacy-password-123", salt, 64).toString("hex"),
      "rider",
      "A first event",
    );
    db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
      "legacy-session",
      7,
      Date.now() + 60000,
    );
    db.prepare("INSERT INTO plans VALUES(42,?,?,?,?,?,?,?)").run(
      "Custom coaching",
      "Previously approved package",
      3750,
      "month",
      JSON.stringify(["Personal feedback"]),
      "Existing offer",
      1,
    );
    db.close();
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "--input-type=module",
        "-e",
        `import {db,getPlans,getUser} from './lib/db.ts';import {verifyPassword} from './lib/password.ts';console.log(JSON.stringify({user:await getUser('legacy-session'),plans:await getPlans(),valid:await verifyPassword('legacy-password-123',(await db.prepare('SELECT password FROM users WHERE id=7').get()).password)}));await db.close();`,
      ],
      {
        env: {
          ...process.env,
          DATA_DIR: dir,
          VERCEL: "",
          TURSO_DATABASE_URL: "",
          TURSO_AUTH_TOKEN: "",
        },
        encoding: "utf8",
      },
    );
    assert.equal(result.status, 0, result.stderr);
    const data = JSON.parse(result.stdout);
    assert.equal(data.valid, true);
    assert.equal(data.user.id, 7);
    assert.equal(data.user.goals, "A first event");
    assert.equal(data.plans.length, 1);
    assert.equal(data.plans[0].id, 42);
    assert.equal(data.plans[0].price, 3750);
    assert.deepEqual(data.plans[0].features, ["Personal feedback"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
