// Runs the real service on a spare port with an empty database: npm test
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

const PORT = 3581;
const URL_ = `http://127.0.0.1:${PORT}`;
const PASSWORD = "a password for tests";
const folder = mkdtempSync(join(tmpdir(), "chess-stats-"));
const env = { ...process.env, DB: join(folder, "test.db"), PORT, HOST: "127.0.0.1", NODE_ENV: "production", ADMIN_OPEN: "1" };
const setPassword = (input) => spawnSync(process.execPath, [join(import.meta.dirname, "set-password.js")], { env, input });
let server;

const post = (path, body, headers = {}) =>
  fetch(URL_ + path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
const stats = (cookie = "", query = "days=7&offset=0") => fetch(`${URL_}/admin/api/stats?${query}`, { headers: { cookie } });
const login = async (ip) => {
  const res = await post("/admin/api/login", { password: PASSWORD }, { "X-Real-IP": ip });
  return res.headers.get("set-cookie");
};

before(async () => {
  server = spawn(process.execPath, [join(import.meta.dirname, "server.js")], { env, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("exit", () => reject(new Error("The service did not start")));
  });
});
after(async () => {
  server.kill();
  await new Promise((resolve) => server.once("exit", resolve));
  rmSync(folder, { recursive: true });
});

test("nobody gets in before a password is set", async () => {
  assert.equal((await post("/admin/api/login", { password: "anything at all" })).status, 503);
  assert.equal((await stats()).status, 401);
});

test("signs in with the right password only", async () => {
  assert.equal(setPassword("short").status, 1);
  assert.equal(setPassword(PASSWORD).status, 0);
  assert.equal((await post("/admin/api/login", { password: "wrong" })).status, 401);
  assert.equal((await post("/admin/api/login", null)).status, 400);

  const cookie = await login("10.0.0.1");
  assert.match(cookie, /HttpOnly; SameSite=Strict; Secure$/);
  assert.equal((await stats(cookie)).status, 200);
  assert.equal((await stats(cookie, "days=5&offset=0")).status, 400);

  await post("/admin/api/logout", {}, { cookie });
  assert.equal((await stats(cookie)).status, 401);
});

test("the dashboard sends strangers to the sign-in page", async () => {
  const res = await fetch(`${URL_}/admin`, { redirect: "manual" });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/admin/login");
});

test("five wrong guesses lock out that address and no other", async () => {
  const guess = (password) => post("/admin/api/login", { password }, { "X-Real-IP": "10.0.0.2" });
  for (let i = 0; i < 5; i++) assert.equal((await guess("wrong")).status, 401);
  assert.equal((await guess(PASSWORD)).status, 429);
  assert.ok(await login("10.0.0.3"));
});

test("counts real visits and ignores junk", async () => {
  const visitor = crypto.randomUUID();
  const agent = { "User-Agent": "Mozilla/5.0 (iPhone) Mobile", "X-Real-IP": "8.8.8.8" };
  const send = (body, headers) => post("/api/event", body, { ...agent, ...headers });
  assert.equal((await send({ type: "visit", visitor })).status, 204);
  assert.equal((await send({ type: "review", visitor, username: "Hikaru" })).status, 204);
  assert.equal((await send({ type: "player", visitor, username: "lichess:Hikaru" })).status, 204);
  assert.equal((await send({ type: "visit", visitor: "me" })).status, 400);
  assert.equal((await send({ type: "drop", visitor })).status, 400);
  assert.equal((await send({ type: "visit", visitor }, { "User-Agent": "Googlebot" })).status, 400);
  assert.equal((await send({ type: "visit", visitor, username: "x".repeat(3000) })).status, 400);

  const data = await (await stats(await login("10.0.0.4"))).json();
  assert.deepEqual(data.summary, { visitors: 1, visits: 1, reviews: 1, players: 1, reviewers: 1, returning: 0, active: 1 });
  assert.deepEqual(data.countries.map((row) => row.country), ["US"]);
  assert.deepEqual(data.devices.map((row) => row.device), ["Phone"]);
  assert.equal(data.timeline.length, 7);
});
