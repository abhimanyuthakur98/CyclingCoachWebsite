import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { appOrigin } from "../lib/app-origin.js";

test(
  "production homepage remains available on Vercel without a database",
  { skip: !process.env.TEST_PRODUCTION },
  async () => {
    const temp = mkdtempSync(path.join(tmpdir(), "sherpa-vercel-page-"));
    const dataDir = path.join(temp, "must-not-create");
    const port = 24000 + Math.floor(Math.random() * 10000);
    const child = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(port),
      ],
      {
        env: {
          ...process.env,
          VERCEL: "1",
          TURSO_DATABASE_URL: "",
          TURSO_AUTH_TOKEN: "",
          DATA_DIR: dataDir,
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    const stopped = new Promise((resolve) => child.once("exit", resolve));
    try {
      const deadline = Date.now() + 20000;
      let response;
      while (Date.now() < deadline) {
        try {
          response = await fetch(`http://127.0.0.1:${port}/`);
          break;
        } catch {}
        if (child.exitCode !== null) throw Error(output);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      assert.ok(response, output);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.match(html, /EVERY RIDE/);
      assert.match(html, /Foundation/);
      assert.match(html, /Preview: accounts/);
      const signup = await fetch(`http://127.0.0.1:${port}/api/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Test",
          email: "rider@example.com",
          password: "test-password-123",
        }),
      });
      assert.equal(signup.status, 503);
      assert.equal(existsSync(dataDir), false);
    } finally {
      child.kill();
      await stopped;
      rmSync(temp, { recursive: true, force: true });
    }
  },
);

test("Vercel without credentials serves plans and rejects account writes without creating local storage", () => {
  const temp = mkdtempSync(path.join(tmpdir(), "sherpa-vercel-"));
  const dataDir = path.join(temp, "must-not-create");
  try {
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "--input-type=module",
        "-e",
        `
      import assert from 'node:assert/strict';
      import {db, getPlans, getUser, databaseConfigured, DatabaseUnavailableError} from './lib/db.ts';
      import {handler} from './lib/api.ts';
      assert.equal(databaseConfigured(), false);
      assert.equal((await getPlans()).length, 3);
      assert.equal(await getUser('old-cookie'), null);
      await assert.rejects(db.prepare('SELECT * FROM users').all(), DatabaseUnavailableError);
      for (const [method, url, expected] of [['GET','/api/plans',200],['GET','/api/me',200],['POST','/api/signup',503],['POST','/api/messages',503]]) {
        let status, body;
        await handler({method,url,headers:{}}, {setHeader(){},writeHead(code){status=code},end(value){body=JSON.parse(value)}});
        assert.equal(status,expected);
        if(expected===503) assert.match(body.error,/temporarily unavailable/);
      }
      await db.close();
    `,
      ],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          VERCEL: "1",
          TURSO_DATABASE_URL: "",
          TURSO_AUTH_TOKEN: "",
          DATA_DIR: dataDir,
        },
      },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync(dataDir), false);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test("database transaction rollback prevents partially created accounts", () => {
  const temp = mkdtempSync(path.join(tmpdir(), "sherpa-transaction-"));
  try {
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "--input-type=module",
        "-e",
        `
      import assert from 'node:assert/strict';
      import {db,getPlans} from './lib/db.ts';
      await Promise.all([getPlans(),getPlans()]);
      assert.equal((await getPlans()).length,3);
      await assert.rejects(db.transaction(async tx => {
        await tx.prepare("INSERT INTO users(name,email,password) VALUES(?,?,?)").run('Rider','rollback@example.com','hash');
        throw new Error('identity failed');
      }), /identity failed/);
      assert.equal(await db.prepare('SELECT * FROM users WHERE email=?').get('rollback@example.com'),undefined);
      await db.close();
    `,
      ],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          VERCEL: "",
          TURSO_DATABASE_URL: "",
          TURSO_AUTH_TOKEN: "",
          DATA_DIR: temp,
        },
      },
    );
    assert.equal(result.status, 0, result.stderr);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test("Vercel origins use HTTPS and distinguish production from preview", () => {
  assert.equal(
    appOrigin({
      VERCEL_ENV: "production",
      VERCEL_PROJECT_PRODUCTION_URL: "cycling-coach-website.vercel.app",
      VERCEL_URL: "deployment.vercel.app",
    }),
    "https://cycling-coach-website.vercel.app",
  );
  assert.equal(
    appOrigin({
      VERCEL_ENV: "preview",
      VERCEL_PROJECT_PRODUCTION_URL: "cycling-coach-website.vercel.app",
      VERCEL_URL: "preview.vercel.app",
    }),
    "https://preview.vercel.app",
  );
  assert.equal(
    appOrigin({
      APP_URL: "https://custom.example",
      VERCEL_URL: "deployment.vercel.app",
    }),
    "https://custom.example",
  );
  assert.equal(appOrigin({ PORT: "3100" }), "http://localhost:3100");
});
