import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const dir = mkdtempSync(path.join(tmpdir(), "sherpa-test-"));
const port = 13000 + Math.floor(Math.random() * 10000);
let child;
const env = {
  ...process.env,
  VERCEL: "",
  TURSO_DATABASE_URL: "",
  TURSO_AUTH_TOKEN: "",
  DATA_DIR: dir,
  PORT: String(port),
  ADMIN_EMAIL: "coach@example.com",
  ADMIN_PASSWORD: "test-coach-password-123",
};
async function call(route, body, cookie) {
  const r = await fetch(`http://127.0.0.1:${port}/api/${route}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: r.status,
    data: await r.json(),
    cookie: r.headers.get("set-cookie")?.split(";")[0],
  };
}
before(async () => {
  const setup = spawnSync(
    process.execPath,
    ["--import", "tsx", "scripts/create-admin.ts"],
    { env, encoding: "utf8" },
  );
  assert.equal(setup.status, 0, setup.stderr);
  child = spawn(
    process.execPath,
    process.env.TEST_PRODUCTION
      ? [
          "node_modules/next/dist/bin/next",
          "start",
          "--hostname",
          "127.0.0.1",
          "--port",
          String(port),
        ]
      : ["--import", "tsx", "scripts/api-test-server.ts"],
    { env, stdio: ["ignore", "pipe", "pipe"] },
  );
  child.stderr.on("data", (chunk) => process.stderr.write(chunk));
  await new Promise((resolve, reject) => {
    child.stdout.once("data", resolve);
    child.once("error", reject);
    child.once("exit", (code) => reject(Error("Server exited " + code)));
  });
  const deadline = Date.now() + 15000;
  while (true) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/plans`);
      if (response.ok) break;
    } catch {}
    if (Date.now() > deadline) throw Error("Server did not become ready");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
});
after(async () => {
  if (child) {
    const stopped = new Promise((r) => child.once("exit", r));
    child.kill();
    await stopped;
  }
  rmSync(dir, { recursive: true, force: true });
});
test("rider and coach workflows, persistence, and access boundaries", async () => {
  if (process.env.TEST_PRODUCTION) {
    const page = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /EVERY RIDE/);
    assert.match(html, /Foundation/);
    assert.match(html, /Pause mountain ride/);
    const dashboard = await fetch(`http://127.0.0.1:${port}/dashboard`, {
      redirect: "manual",
    });
    if (dashboard.status === 307)
      assert.match(dashboard.headers.get("location"), /login=1/);
    else {
      // Next streams a meta redirect when the shared loading shell has already flushed.
      assert.equal(dashboard.status, 200);
      const redirected = await dashboard.text();
      assert.match(redirected, /<meta[^>]+http-equiv="refresh"[^>]+login=1/);
      assert.doesNotMatch(redirected, /Your coaching plans|Welcome, Ashish/);
    }
    const icon = await fetch(`http://127.0.0.1:${port}/favicon.svg`);
    assert.equal(icon.status, 200);
    assert.match(icon.headers.get("content-type"), /svg/);
  }
  const plans = await call("plans");
  assert.equal(plans.data.length, 3);
  assert.equal((await call("plans", {})).status, 401);
  const signup = await call("signup", {
    name: "Test Rider",
    email: "rider@example.com",
    password: "rider-password-123",
    goals: "First century",
  });
  assert.equal(signup.status, 200);
  const rider = signup.cookie;
  if (process.env.TEST_PRODUCTION) {
    const dashboard = await fetch(`http://127.0.0.1:${port}/dashboard`, {
      headers: { Cookie: rider },
    });
    assert.equal(dashboard.status, 200);
    assert.match(await dashboard.text(), /Welcome/);
  }
  assert.equal(
    (
      await call("signup", {
        name: "Duplicate",
        email: "rider@example.com",
        password: "rider-password-123",
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await call("login", {
        email: "rider@example.com",
        password: "wrong-password",
      })
    ).status,
    401,
  );
  assert.equal((await call("plans", {}, rider)).status, 403);
  assert.equal(
    (await call("requests", { planId: plans.data[0].id }, rider)).status,
    201,
  );
  assert.equal(
    (await call("requests", { planId: plans.data[0].id }, rider)).status,
    400,
  );
  assert.equal(
    (await call("messages", { body: "My goal is a century ride." }, rider))
      .status,
    201,
  );
  const other = await call("signup", {
    name: "Other Rider",
    email: "other@example.com",
    password: "other-password-123",
  });
  assert.equal(
    (
      await call(
        "messages?userId=" + signup.data.user.id,
        undefined,
        other.cookie,
      )
    ).data.length,
    0,
  );
  assert.equal(
    (await call("requests", undefined, other.cookie)).data.length,
    0,
  );
  const admin = (
    await call("login", {
      email: "coach@example.com",
      password: env.ADMIN_PASSWORD,
    })
  ).cookie;
  const requests = await call("requests", undefined, admin);
  assert.equal(requests.data.length, 1);
  assert.equal(
    (
      await call(
        "request-status",
        { id: requests.data[0].id, status: "Active" },
        rider,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        "request-status",
        { id: requests.data[0].id, status: "Active" },
        admin,
      )
    ).status,
    200,
  );
  assert.equal(
    (await call("requests", undefined, rider)).data[0].status,
    "Active",
  );
  await call(
    "messages",
    { userId: signup.data.user.id, body: "Let’s discuss your training." },
    admin,
  );
  assert.equal((await call("messages", undefined, rider)).data.length, 2);
  const p = {
    name: "Custom package",
    description: "A custom coaching package",
    price: 5000,
    period: "month",
    features: ["Weekly feedback"],
    offer: "Intro offer",
    active: true,
  };
  assert.equal((await call("plans", p, admin)).status, 200);
  let all = (await call("plans")).data;
  assert.equal(all.length, 4);
  const id = all.at(-1).id;
  await call("plans", { ...p, id, active: false }, admin);
  assert.equal((await call("plans")).data.length, 3);
  assert.equal((await call("requests", { planId: id }, rider)).status, 400);
  assert.equal((await call("plans", { ...p, price: -1 }, admin)).status, 400);
  await call("logout", {}, rider);
  assert.equal((await call("requests", undefined, rider)).status, 401);
  const again = await call("login", {
    email: "rider@example.com",
    password: "rider-password-123",
  });
  assert.equal(
    (await call("messages", undefined, again.cookie)).data.length,
    2,
  );
  const csrf = await fetch(`http://127.0.0.1:${port}/api/messages`, {
    method: "POST",
    headers: {
      Origin: "https://untrusted.example",
      Cookie: again.cookie,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ body: "Blocked" }),
  });
  assert.equal(csrf.status, 403);
  assert.equal(
    (await call("plans", { ...p, active: "false" }, admin)).status,
    400,
  );
  assert.equal(
    (await call("messages", { body: "x".repeat(4001) }, again.cookie)).status,
    400,
  );
  assert.equal(
    (await call("request-status", { id: 999999, status: "Active" }, admin))
      .status,
    404,
  );
  for (let i = 0; i < 102; i++)
    assert.equal(
      (await call("messages", { body: `Message ${i}` }, again.cookie)).status,
      201,
    );
  const newest = (await call("messages", undefined, again.cookie)).data;
  assert.equal(newest.length, 100);
  const earlier = (
    await call("messages?before=" + newest[0].id, undefined, again.cookie)
  ).data;
  assert.equal(earlier.length, 4);
  assert.equal(new Set([...earlier, ...newest].map((m) => m.id)).size, 104);
  assert.equal(
    (await call("messages?before=" + newest[0].id, undefined, other.cookie))
      .data.length,
    0,
  );
  const method = await fetch(`http://127.0.0.1:${port}/api/plans`, {
    method: "DELETE",
    headers: { Cookie: admin },
  });
  assert.equal(method.status, 405);
});
