import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { generateKeyPair, SignJWT, jwtVerify, exportPKCS8 } from "jose";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { createSocialAuth } from "../social-auth.js";

const { publicKey, privateKey } = await generateKeyPair("RS256");
function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(
    `CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,email TEXT UNIQUE,password TEXT,role TEXT DEFAULT 'rider');CREATE TABLE sessions(token TEXT,user_id INTEGER,expires INTEGER);`,
  );
  let claims = {},
    nonce,
    issuer = "https://accounts.google.com",
    audience = "test-client";
  const auth = createSocialAuth(db, {
    env: {
      APP_URL: "http://localhost:3100",
      GOOGLE_CLIENT_ID: "test-client",
      GOOGLE_CLIENT_SECRET: "test-secret",
    },
    fetchImpl: async (url, options) => {
      assert.equal(url, "https://oauth2.googleapis.com/token");
      assert.equal(options.body.get("client_secret"), "test-secret");
      assert.ok(options.body.get("code_verifier"));
      const id_token = await new SignJWT({
        email: "rider@example.com",
        email_verified: true,
        name: "Rider",
        nonce,
        ...claims,
      })
        .setProtectedHeader({ alg: "RS256" })
        .setIssuer(issuer)
        .setAudience(audience)
        .setSubject("google-subject")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);
      return { ok: true, json: async () => ({ id_token }) };
    },
    verifyToken: (token, keys, options) => jwtVerify(token, publicKey, options),
  });
  async function request(path, cookie) {
    const res = {
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      writeHead(status, headers) {
        this.status = status;
        Object.assign(this.headers, headers);
      },
      end(body) {
        this.body = body;
      },
    };
    await auth.handle(
      { method: "GET", headers: { host: "localhost:3100", cookie } },
      res,
      new URL(path, "http://localhost:3100"),
    );
    return res;
  }
  async function start() {
    const r = await request("/api/auth/google/start?plan=2");
    const url = new URL(r.headers.Location);
    nonce = url.searchParams.get("nonce");
    return {
      state: url.searchParams.get("state"),
      cookie: r.headers["Set-Cookie"].split(";")[0],
      url,
    };
  }
  return {
    db,
    auth,
    request,
    start,
    setClaims: (c) => {
      claims = c;
    },
    setAudience: (a) => {
      audience = a;
    },
  };
}
test("Google authorization, verified identity, session, plan continuation, and replay protection", async () => {
  const f = fixture();
  const s = await f.start();
  assert.equal(s.url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(
    s.url.searchParams.get("redirect_uri"),
    "http://localhost:3100/api/auth/google/callback",
  );
  const result = await f.request(
    "/api/auth/google/callback?code=test&state=" + s.state,
    s.cookie,
  );
  assert.equal(
    result.headers.Location,
    "http://localhost:3100/#signed-in&plan=2",
  );
  assert.match(result.headers["Set-Cookie"], /HttpOnly/);
  assert.equal(f.db.prepare("SELECT role FROM users").get().role, "rider");
  assert.equal(f.db.prepare("SELECT count(*) n FROM sessions").get().n, 1);
  const replay = await f.request(
    "/api/auth/google/callback?code=test&state=" + s.state,
    s.cookie,
  );
  assert.match(replay.headers.Location, /auth_error=invalid/);
  const again = await f.start();
  await f.request(
    "/api/auth/google/callback?code=test&state=" + again.state,
    again.cookie,
  );
  assert.equal(f.db.prepare("SELECT count(*) n FROM users").get().n, 1);
  f.db.close();
});
test("OAuth rejects missing browser cookie, wrong nonce, unverified email, and wrong audience", async () => {
  for (const scenario of ["cookie", "nonce", "email", "audience"]) {
    const f = fixture();
    const s = await f.start();
    if (scenario === "nonce") f.setClaims({ nonce: "wrong" });
    if (scenario === "email") f.setClaims({ email_verified: false });
    if (scenario === "audience") f.setAudience("other-client");
    const r = await f.request(
      "/api/auth/google/callback?code=test&state=" + s.state,
      scenario === "cookie" ? undefined : s.cookie,
    );
    assert.match(r.headers.Location, /auth_error=/);
    assert.equal(f.db.prepare("SELECT count(*) n FROM sessions").get().n, 0);
    f.db.close();
  }
});
test("OAuth cannot take over a pre-existing email or coach account", async () => {
  const f = fixture();
  f.db
    .prepare(
      "INSERT INTO users(name,email,password,role) VALUES('Coach','rider@example.com','hash','admin')",
    )
    .run();
  const s = await f.start();
  const r = await f.request(
    "/api/auth/google/callback?code=test&state=" + s.state,
    s.cookie,
  );
  assert.match(r.headers.Location, /auth_error=existing/);
  assert.equal(f.db.prepare("SELECT count(*) n FROM sessions").get().n, 0);
  f.db.close();
});
test("Cancellation and unconfigured Apple are handled without creating sessions", async () => {
  const f = fixture();
  assert.equal(f.auth.status().apple.enabled, false);
  const apple = await f.request("/api/auth/apple/start");
  assert.match(apple.headers.Location, /auth_error=unavailable/);
  const s = await f.start();
  const cancel = await f.request(
    "/api/auth/google/callback?error=access_denied&state=" + s.state,
    s.cookie,
  );
  assert.match(cancel.headers.Location, /auth_error=cancelled/);
  f.db.close();
});
test("Apple HTTPS form-post callback validates tokens and preserves the first display name", async () => {
  const temp = mkdtempSync(path.join(tmpdir(), "sherpa-apple-"));
  const db = new DatabaseSync(":memory:");
  try {
    const appleKey = await generateKeyPair("ES256", { extractable: true });
    const keyPath = path.join(temp, "test.p8");
    writeFileSync(keyPath, await exportPKCS8(appleKey.privateKey));
    db.exec(
      "CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,email TEXT UNIQUE,password TEXT,role TEXT DEFAULT 'rider');CREATE TABLE sessions(token TEXT,user_id INTEGER,expires INTEGER);",
    );
    let nonce;
    const auth = createSocialAuth(db, {
      env: {
        APP_URL: "https://coaching.example",
        APPLE_CLIENT_ID: "service-id",
        APPLE_TEAM_ID: "team-id",
        APPLE_KEY_ID: "key-id",
        APPLE_PRIVATE_KEY_PATH: keyPath,
      },
      verifyToken: (token, keys, options) =>
        jwtVerify(token, publicKey, options),
      fetchImpl: async (url, options) => {
        assert.equal(url, "https://appleid.apple.com/auth/token");
        await jwtVerify(options.body.get("client_secret"), appleKey.publicKey, {
          issuer: "team-id",
          subject: "service-id",
          audience: "https://appleid.apple.com",
        });
        const id_token = await new SignJWT({
          email: "private@privaterelay.appleid.com",
          email_verified: "true",
          nonce,
        })
          .setProtectedHeader({ alg: "RS256" })
          .setIssuer("https://appleid.apple.com")
          .setAudience("service-id")
          .setSubject("apple-sub")
          .setIssuedAt()
          .setExpirationTime("5m")
          .sign(privateKey);
        return { ok: true, json: async () => ({ id_token }) };
      },
    });
    const response = () => ({
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      writeHead(status, h) {
        Object.assign(this.headers, h);
      },
      end() {},
    });
    const start = response();
    await auth.handle(
      { method: "GET", headers: { host: "coaching.example" } },
      start,
      new URL("https://coaching.example/api/auth/apple/start"),
    );
    assert.match(start.headers["Set-Cookie"], /SameSite=None; Secure/);
    const url = new URL(start.headers.Location);
    assert.equal(url.searchParams.get("response_mode"), "form_post");
    nonce = url.searchParams.get("nonce");
    const req = Readable.from([
      new URLSearchParams({
        state: url.searchParams.get("state"),
        code: "apple-code",
        user: JSON.stringify({
          name: { firstName: "Test", lastName: "Rider" },
        }),
      }).toString(),
    ]);
    req.method = "POST";
    req.headers = {
      "content-type": "application/x-www-form-urlencoded",
      cookie: start.headers["Set-Cookie"].split(";")[0],
    };
    const result = response();
    await auth.handle(
      req,
      result,
      new URL("https://coaching.example/api/auth/apple/callback"),
    );
    assert.equal(
      result.headers.Location,
      "https://coaching.example/#signed-in",
    );
    assert.match(result.headers["Set-Cookie"], /; Secure/);
    assert.equal(db.prepare("SELECT name FROM users").get().name, "Test Rider");
  } finally {
    db.close();
    rmSync(temp, { recursive: true, force: true });
  }
});
