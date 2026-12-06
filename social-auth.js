import { randomBytes, createHash } from "node:crypto";
import { createRemoteJWKSet, jwtVerify, SignJWT, importPKCS8 } from "jose";
import { readFileSync } from "node:fs";
import { appOrigin } from "./lib/app-origin.js";

const providers = {
  google: {
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    keys: "https://www.googleapis.com/oauth2/v3/certs",
    issuer: ["https://accounts.google.com", "accounts.google.com"],
  },
  apple: {
    authorize: "https://appleid.apple.com/auth/authorize",
    token: "https://appleid.apple.com/auth/token",
    keys: "https://appleid.apple.com/auth/keys",
    issuer: "https://appleid.apple.com",
  },
};
const random = () => randomBytes(32).toString("hex");
export function createSocialAuth(
  db,
  { env = process.env, fetchImpl = fetch, verifyToken } = {},
) {
  let schemaReady;
  const ensureSchema = () =>
    (schemaReady ??= Promise.resolve(
      db.exec(
        `CREATE TABLE IF NOT EXISTS identities(provider TEXT,subject TEXT,user_id INTEGER REFERENCES users(id),PRIMARY KEY(provider,subject)); CREATE TABLE IF NOT EXISTS oauth_states(state TEXT PRIMARY KEY,provider TEXT,nonce TEXT,verifier TEXT,expires INTEGER,plan_id INTEGER);`,
      ),
    ).catch((error) => {
      schemaReady = undefined;
      throw error;
    }));
  const origin = appOrigin(env);
  const secure = origin.startsWith("https:");
  const keys = Object.fromEntries(
    Object.entries(providers).map(([name, p]) => [
      name,
      createRemoteJWKSet(new URL(p.keys)),
    ]),
  );
  const config = (name) => ({
    id: env[name.toUpperCase() + "_CLIENT_ID"],
    secret: env[name.toUpperCase() + "_CLIENT_SECRET"],
  });
  function available(name) {
    const c = config(name);
    if (name === "google") return !!(c.id && c.secret);
    return !!(
      c.id &&
      env.APPLE_TEAM_ID &&
      env.APPLE_KEY_ID &&
      env.APPLE_PRIVATE_KEY_PATH &&
      secure &&
      !["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname)
    );
  }
  function status() {
    return Object.fromEntries(
      Object.keys(providers).map((name) => [
        name,
        {
          enabled: available(name),
          message: available(name)
            ? ""
            : name === "apple"
              ? "Apple sign-in will be available once the website launches."
              : "Google sign-in is not available yet. Please use email.",
        },
      ]),
    );
  }
  async function session(res, userId) {
    const token = random();
    await db
      .prepare("INSERT INTO sessions VALUES(?,?,?)")
      .run(token, userId, Date.now() + 604800000);
    res.setHeader(
      "Set-Cookie",
      `session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${secure ? "; Secure" : ""}`,
    );
  }
  async function secret(name) {
    if (name === "google") return config(name).secret;
    const key = await importPKCS8(
      readFileSync(env.APPLE_PRIVATE_KEY_PATH, "utf8"),
      "ES256",
    );
    return new SignJWT({})
      .setProtectedHeader({ alg: "ES256", kid: env.APPLE_KEY_ID })
      .setIssuer(env.APPLE_TEAM_ID)
      .setSubject(config(name).id)
      .setAudience("https://appleid.apple.com")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(key);
  }
  async function handle(req, res, url) {
    if (url.pathname === "/api/auth/providers") {
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(status()));
      return true;
    }
    const match = url.pathname.match(
      /^\/api\/auth\/(google|apple)\/(start|callback)$/,
    );
    if (!match) return false;
    const [, name, action] = match;
    res.setHeader("Cache-Control", "no-store");
    const redirect = (location) => {
      res.writeHead(303, { Location: location });
      res.end();
    };
    const cookieName = "oauth_" + name;
    try {
      if (!available(name)) throw Error("unavailable");
      await ensureSchema();
      if (action === "start") {
        if (req.method !== "GET") throw Error("invalid");
        // Always begin on the configured origin so state and session cookies share a host.
        if (req.headers.host !== new URL(origin).host) {
          redirect(origin + url.pathname + url.search);
          return true;
        }
        await db
          .prepare("DELETE FROM oauth_states WHERE expires<?")
          .run(Date.now());
        const state = random(),
          nonce = random(),
          verifier = random();
        const planId = Number(url.searchParams.get("plan")) || null;
        await db
          .prepare("INSERT INTO oauth_states VALUES(?,?,?,?,?,?)")
          .run(
            state,
            name,
            nonce,
            verifier,
            Date.now() + 600000,
            Number.isSafeInteger(planId) ? planId : null,
          );
        res.setHeader(
          "Set-Cookie",
          `${cookieName}=${state}; HttpOnly; Path=/api/auth/${name}; Max-Age=600; SameSite=${name === "apple" ? "None" : "Lax"}${secure ? "; Secure" : ""}`,
        );
        const target = new URL(providers[name].authorize);
        target.search = new URLSearchParams({
          client_id: config(name).id,
          redirect_uri: origin + `/api/auth/${name}/callback`,
          response_type: "code",
          scope: name === "google" ? "openid email profile" : "name email",
          state,
          nonce,
          ...(name === "google"
            ? {
                code_challenge: createHash("sha256")
                  .update(verifier)
                  .digest("base64url"),
                code_challenge_method: "S256",
              }
            : { response_mode: "form_post" }),
        }).toString();
        redirect(target.href);
        return true;
      }
      let params = url.searchParams;
      if (name === "apple") {
        if (
          req.method !== "POST" ||
          !req.headers["content-type"]?.startsWith(
            "application/x-www-form-urlencoded",
          )
        )
          throw Error("invalid");
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 20000) throw Error("invalid");
        }
        params = new URLSearchParams(raw);
      } else if (req.method !== "GET") throw Error("invalid");
      const state = params.get("state"),
        cookie = (req.headers.cookie || "")
          .split("; ")
          .find((c) => c.startsWith(cookieName + "="))
          ?.slice(cookieName.length + 1);
      if (!state || cookie !== state) throw Error("invalid");
      const flow = await db
        .prepare(
          "DELETE FROM oauth_states WHERE state=? AND provider=? AND expires>? RETURNING *",
        )
        .get(state, name, Date.now());
      if (!flow) throw Error("invalid");
      res.setHeader(
        "Set-Cookie",
        `${cookieName}=; HttpOnly; Path=/api/auth/${name}; Max-Age=0; SameSite=${name === "apple" ? "None" : "Lax"}${secure ? "; Secure" : ""}`,
      );
      if (params.has("error")) throw Error("cancelled");
      if (!params.get("code")) throw Error("invalid");
      const response = await fetchImpl(providers[name].token, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        signal: AbortSignal.timeout(15000),
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: params.get("code"),
          client_id: config(name).id,
          client_secret: await secret(name),
          redirect_uri: origin + `/api/auth/${name}/callback`,
          ...(name === "google" ? { code_verifier: flow.verifier } : {}),
        }),
      });
      if (!response.ok) throw Error("invalid");
      const tokens = await response.json();
      const { payload } = await (verifyToken || jwtVerify)(
        tokens.id_token,
        keys[name],
        {
          issuer: providers[name].issuer,
          audience: config(name).id,
          algorithms: ["RS256"],
          requiredClaims: ["exp", "iat", "sub", "nonce"],
        },
      );
      if (
        payload.nonce !== flow.nonce ||
        typeof payload.sub !== "string" ||
        !payload.sub
      )
        throw Error("invalid");
      let identity = await db
        .prepare(
          "SELECT user_id FROM identities WHERE provider=? AND subject=?",
        )
        .get(name, payload.sub);
      if (!identity) {
        if (
          ![true, "true"].includes(payload.email_verified) ||
          typeof payload.email !== "string" ||
          !/^\S+@\S+\.\S+$/.test(payload.email) ||
          payload.email.length > 254
        )
          throw Error("email");
        const email = payload.email.toLowerCase();
        // Never grant access to an existing account solely by matching its email.
        if (await db.prepare("SELECT id FROM users WHERE email=?").get(email))
          throw Error("existing");
        let displayName =
          typeof payload.name === "string"
            ? payload.name.slice(0, 100)
            : "Rider";
        if (name === "apple" && params.has("user")) {
          try {
            const profile = JSON.parse(params.get("user"));
            displayName =
              [profile.name?.firstName, profile.name?.lastName]
                .filter((v) => typeof v === "string")
                .join(" ")
                .slice(0, 100) || "Rider";
          } catch {}
        }
        identity = await inTransaction(db, async (tx) => {
          const result = await tx
            .prepare("INSERT INTO users(name,email,password) VALUES(?,?,'')")
            .run(displayName, email);
          const created = { user_id: Number(result.lastInsertRowid) };
          await tx
            .prepare("INSERT INTO identities VALUES(?,?,?)")
            .run(name, payload.sub, created.user_id);
          return created;
        });
      }
      await session(res, identity.user_id);
      redirect(
        origin + "/#signed-in" + (flow.plan_id ? "&plan=" + flow.plan_id : ""),
      );
      return true;
    } catch (error) {
      const code = ["unavailable", "cancelled", "existing", "email"].includes(
        error.message,
      )
        ? error.message
        : "invalid";
      redirect(origin + "/?auth_error=" + code);
      return true;
    }
  }
  return { handle, status, session, origin, secure };
}

// Native SQLite support is retained for the OAuth unit-test fixtures.
async function inTransaction(db, work) {
  if (db.transaction) return db.transaction(work);
  db.exec("BEGIN");
  try {
    const result = await work(db);
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
