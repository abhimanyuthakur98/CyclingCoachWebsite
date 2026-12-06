import type { IncomingMessage, ServerResponse } from "node:http";
import { ZodError } from "zod";
import {
  db,
  getPlans,
  getUser,
  databaseConfigured,
  DatabaseUnavailableError,
} from "./db";
import { hashPassword, verifyPassword } from "./password";
import {
  loginSchema,
  signupSchema,
  planSchema,
  requestSchema,
  messageSchema,
  statusSchema,
} from "./validation";
import { createSocialAuth } from "../social-auth.js";

const social = createSocialAuth(db);
class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function handler(req: IncomingMessage, res: ServerResponse) {
  const send = (status: number, data: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  res.setHeader("Cache-Control", "no-store");
  try {
    const url = new URL(req.url || "/", "http://localhost");
    const route = url.pathname;
    if (!databaseConfigured()) {
      if (req.method === "GET" && route === "/api/plans")
        return send(200, await getPlans());
      if (req.method === "GET" && route === "/api/me")
        return send(200, { user: null });
      throw new DatabaseUnavailableError();
    }
    if (await social.handle(req, res, url)) return;
    if (!["GET", "POST"].includes(req.method || "")) {
      res.setHeader("Allow", "GET, POST");
      return send(405, { error: "Method not allowed." });
    }
    if (req.method === "POST" && req.headers.origin) {
      const allowed = new Set([
        social.origin,
        `http://localhost:${process.env.PORT || 3100}`,
        `http://127.0.0.1:${process.env.PORT || 3100}`,
      ]);
      if (!allowed.has(req.headers.origin))
        throw new HttpError(403, "Invalid request origin");
    }
    let body: unknown = {};
    if (req.method === "POST") {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (Buffer.byteLength(raw) > 20000)
          throw new HttpError(413, "Request too large");
      }
      body = raw ? JSON.parse(raw) : {};
    }
    const token = (req.headers.cookie || "").match(
      /(?:^|;\s*)session=([a-f0-9]+)/,
    )?.[1];
    const user = await getUser(token);
    if (route === "/api/me" && req.method === "GET") return send(200, { user });
    if (route === "/api/plans" && req.method === "GET")
      return send(200, await getPlans(user?.role === "admin"));
    if (
      ["/api/login", "/api/signup"].includes(route) &&
      req.method === "POST"
    ) {
      const key = req.socket.remoteAddress || "local";
      const now = Date.now();
      await db.prepare("DELETE FROM login_attempts WHERE expires<?").run(now);
      await db
        .prepare(
          "INSERT INTO login_attempts VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1",
        )
        .run(key, now + 600000);
      if (
        Number(
          (
            await db
              .prepare("SELECT count FROM login_attempts WHERE key=?")
              .get(key)
          )?.count,
        ) > 30
      )
        throw new HttpError(429, "Too many attempts. Try again in 10 minutes.");
      const data = loginSchema.parse(body);
      if (route === "/api/signup") {
        const signup = signupSchema.parse(body);
        if (
          await db
            .prepare("SELECT id FROM users WHERE email=?")
            .get(signup.email)
        )
          throw new HttpError(409, "An account already exists for this email.");
        const hash = await hashPassword(signup.password);
        try {
          await db
            .prepare(
              "INSERT INTO users(name,email,password,goals) VALUES(?,?,?,?)",
            )
            .run(signup.name, signup.email, hash, signup.goals);
        } catch (e) {
          if (String(e).includes("UNIQUE"))
            throw new HttpError(
              409,
              "An account already exists for this email.",
            );
          throw e;
        }
      }
      const account = await db
        .prepare("SELECT * FROM users WHERE email=?")
        .get(data.email);
      // Old versions trimmed passwords; support those hashes while preserving new passwords exactly.
      if (
        !account ||
        !(
          (await verifyPassword(data.password, String(account.password))) ||
          (data.password !== data.password.trim() &&
            (await verifyPassword(
              data.password.trim(),
              String(account.password),
            )))
        )
      )
        throw new HttpError(401, "Email or password is incorrect.");
      await social.session(res, account.id);
      await db.prepare("DELETE FROM sessions WHERE expires<?").run(now);
      const { password: _, ...safe } = account;
      return send(200, { user: safe });
    }
    if (!user) throw new HttpError(401, "Please sign in to continue.");
    if (route === "/api/logout" && req.method === "POST") {
      await db.prepare("DELETE FROM sessions WHERE token=?").run(token!);
      res.setHeader(
        "Set-Cookie",
        `session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${social.secure ? "; Secure" : ""}`,
      );
      return send(200, { ok: true });
    }
    if (route === "/api/requests" && req.method === "GET")
      return send(
        200,
        await db
          .prepare(
            `SELECT r.*,p.name AS plan_name,p.price,u.name,u.email,u.goals FROM requests r JOIN plans p ON p.id=r.plan_id JOIN users u ON u.id=r.user_id ${user.role === "admin" ? "" : "WHERE r.user_id=?"} ORDER BY r.id DESC`,
          )
          .all(...(user.role === "admin" ? [] : [user.id])),
      );
    if (route === "/api/requests" && req.method === "POST") {
      if (user.role !== "rider")
        throw new HttpError(403, "Use a rider account to request coaching.");
      const { planId } = requestSchema.parse(body);
      if (
        !(await db
          .prepare("SELECT id FROM plans WHERE id=? AND active=1")
          .get(planId))
      )
        throw new HttpError(400, "This plan is no longer available.");
      if (
        await db
          .prepare(
            "SELECT id FROM requests WHERE user_id=? AND plan_id=? AND status IN ('Pending','Active')",
          )
          .get(user.id, planId)
      )
        throw new HttpError(400, "You already have a request for this plan.");
      await db
        .prepare("INSERT INTO requests(user_id,plan_id) VALUES(?,?)")
        .run(user.id, planId);
      return send(201, { ok: true });
    }
    if (route === "/api/messages") {
      const message = req.method === "POST" ? messageSchema.parse(body) : null;
      const id =
        user.role === "admin"
          ? Number(message?.userId || url.searchParams.get("userId"))
          : user.id;
      if (
        !Number.isSafeInteger(id) ||
        !(await db
          .prepare("SELECT id FROM users WHERE id=? AND role='rider'")
          .get(id))
      )
        throw new HttpError(400, "Select a rider first.");
      if (req.method === "GET") {
        const before =
          Number(url.searchParams.get("before")) || Number.MAX_SAFE_INTEGER;
        return send(
          200,
          (
            await db
              .prepare(
                "SELECT m.*,u.name,u.role FROM messages m JOIN users u ON u.id=m.sender_id WHERE user_id=? AND m.id<? ORDER BY m.id DESC LIMIT 100",
              )
              .all(id, before)
          ).reverse(),
        );
      }
      await db
        .prepare("INSERT INTO messages(user_id,sender_id,body) VALUES(?,?,?)")
        .run(id, user.id, message!.body);
      return send(201, { ok: true });
    }
    if (user.role !== "admin")
      throw new HttpError(403, "Coach access required.");
    if (route === "/api/riders" && req.method === "GET")
      return send(
        200,
        await db
          .prepare(
            "SELECT id,name,email,goals FROM users WHERE role='rider' ORDER BY id DESC",
          )
          .all(),
      );
    if (route === "/api/plans" && req.method === "POST") {
      const p = planSchema.parse(body);
      const values = [
        p.name,
        p.description,
        p.price,
        p.period,
        JSON.stringify(p.features),
        p.offer,
        p.active ? 1 : 0,
      ];
      if (p.id) {
        if (!(await db.prepare("SELECT id FROM plans WHERE id=?").get(p.id)))
          throw new HttpError(404, "Plan not found.");
        await db
          .prepare(
            "UPDATE plans SET name=?,description=?,price=?,period=?,features=?,offer=?,active=? WHERE id=?",
          )
          .run(...values, p.id);
      } else
        await db
          .prepare(
            "INSERT INTO plans(name,description,price,period,features,offer,active) VALUES(?,?,?,?,?,?,?)",
          )
          .run(...values);
      return send(200, { ok: true });
    }
    if (route === "/api/request-status" && req.method === "POST") {
      const data = statusSchema.parse(body);
      const result = await db
        .prepare("UPDATE requests SET status=? WHERE id=?")
        .run(data.status, data.id);
      if (!result.changes) throw new HttpError(404, "Request not found.");
      return send(200, { ok: true });
    }
    send(404, { error: "Not found." });
  } catch (error) {
    if (error instanceof DatabaseUnavailableError)
      return send(503, { error: error.message });
    if (error instanceof ZodError)
      return send(400, { error: error.issues[0].message });
    if (error instanceof SyntaxError)
      return send(400, { error: "Invalid JSON." });
    if (error instanceof HttpError)
      return send(error.status, { error: error.message });
    console.error(
      "API request failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
    send(500, { error: "Unable to complete the request. Please try again." });
  }
}
