// Counts visits and shows them at /admin, behind a password. nginx sits in front:
// it adds HTTPS, limits request rates, and passes the visitor's address on.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import maxmind from "maxmind";
import { SESSION_DAYS } from "./auth.js";
import { openDb } from "./db.js";

const PORT = Number(process.env.PORT ?? 3500);
const HOST = process.env.HOST ?? "127.0.0.1";
// The live site is HTTPS only; `npm run stats` is plain HTTP.
const SECURE = process.env.NODE_ENV === "production";
/** Skips the password, for trying it out on this computer. */
const OPEN = process.env.ADMIN_OPEN === "1" && !SECURE && HOST === "127.0.0.1";
const MAX_BODY = 2048;
const TYPES = ["visit", "player", "review"];
const RANGES = [1, 7, 30, 90];

const path = (name) => fileURLToPath(new URL(name, import.meta.url));
const db = openDb(process.env.DB ?? path("./stats.db"));
const countries = await maxmind.open(
  fileURLToPath(import.meta.resolve("@ip-location-db/dbip-country-mmdb/dbip-country.mmdb"))
);

const FILES = {
  "/admin": ["admin.html", "text/html; charset=utf-8"],
  "/admin/admin.js": ["admin.js", "text/javascript; charset=utf-8"],
  "/admin/admin.css": ["admin.css", "text/css; charset=utf-8"],
  "/admin/login": ["login.html", "text/html; charset=utf-8"],
  "/admin/login.js": ["login.js", "text/javascript; charset=utf-8"],
  "/admin/login.css": ["login.css", "text/css; charset=utf-8"],
  "/admin/nunito.woff2": ["nunito.woff2", "font/woff2"],
};

async function readBody(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > MAX_BODY) throw new Error("Too long");
  }
  return JSON.parse(body);
}

/** The value if it is text of the expected form, else null. */
const text = (value, form) => (typeof value === "string" && form.test(value) ? value : null);

/** Keeps only what is expected; anyone can post here. */
function toEvent(body, req) {
  if (!TYPES.includes(body?.type) || !text(body.visitor, /^[0-9a-f-]{36}$/)) return null;
  const agent = req.headers["user-agent"] ?? "";
  if (/bot|crawl|spider|headless/i.test(agent)) return null;
  const ip = ipOf(req);
  return {
    at: Date.now(),
    type: body.type,
    visitor: body.visitor,
    ip,
    country: maxmind.validate(ip) ? countries.get(ip)?.country_code ?? null : null,
    device: /iPad|Tablet/i.test(agent) ? "Tablet" : /Mobi|Android/i.test(agent) ? "Phone" : "Computer",
    username: text(body.username, /^(lichess:)?[\w-]{2,30}$/),
    typed: body.typed === true ? 1 : 0,
    referrer: text(body.referrer, /^[a-z0-9.-]{3,100}$/),
  };
}

const ipOf = (req) => String(req.headers["x-real-ip"] ?? req.socket.remoteAddress).replace(/^::ffff:/, "");

const COOKIE = "chess_admin";
const tokenOf = (req) => req.headers.cookie?.match(/(?:^|; )chess_admin=([\w-]{43})(?:;|$)/)?.[1];
const cookie = (token, seconds) =>
  `${COOKIE}=${token}; Path=/admin; Max-Age=${seconds}; HttpOnly; SameSite=Strict${SECURE ? "; Secure" : ""}`;

const HEADERS = {
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; " +
    "connect-src 'self' https://api.chess.com; img-src 'self' https://images.chesscomfiles.com; " +
    "base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

const server = createServer(async (req, res) => {
  const send = (status, headers = {}, body) => res.writeHead(status, { ...HEADERS, ...headers }).end(body);
  const json = (status, body, headers) =>
    send(status, { "Content-Type": "application/json", ...headers }, JSON.stringify(body));
  try {
    const url = new URL(req.url, "http://localhost");
    const route = `${req.method} ${url.pathname.replace(/\/$/, "")}`;
    const signedIn = () => OPEN || db.auth.isSignedIn(tokenOf(req));

    if (route === "POST /api/event") {
      const event = toEvent(await readBody(req).catch(() => null), req);
      if (event) db.add(event);
      return send(event ? 204 : 400);
    }
    if (req.method === "POST" && url.pathname.startsWith("/admin/")) {
      // Other sites can't send this type without asking first.
      if (!req.headers["content-type"]?.startsWith("application/json")) return send(415);
      if (route === "POST /admin/api/login") {
        const password = (await readBody(req).catch(() => null))?.password;
        if (typeof password !== "string" || !password) return json(400, { error: "wrong" });
        if (!db.auth.hasPassword()) return json(503, { error: "unset" });
        const { token, error } = await db.auth.login(password, ipOf(req));
        if (error) return json(error === "wait" ? 429 : 401, { error });
        return json(200, {}, { "Set-Cookie": cookie(token, SESSION_DAYS * 86_400) });
      }
      if (route === "POST /admin/api/logout") {
        db.auth.logout(tokenOf(req));
        return json(200, {}, { "Set-Cookie": cookie("", 0) });
      }
      return send(404);
    }
    if (req.method !== "GET") return send(405);

    if (route === "GET /admin/api/stats") {
      if (!signedIn()) return json(401, { error: "signed out" });
      const days = Number(url.searchParams.get("days"));
      const offset = Number(url.searchParams.get("offset"));
      if (!RANGES.includes(days) || !Number.isInteger(offset) || Math.abs(offset) > 900) return send(400);
      return json(200, db.stats(days, offset));
    }
    if (route === "GET /admin" && !signedIn()) return send(303, { Location: "/admin/login" });
    const file = FILES[route.slice(4)];
    if (!file) return send(404);
    return send(200, { "Content-Type": file[1] }, await readFile(path(`./public/${file[0]}`)));
  } catch (error) {
    console.error(error);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});

function tidy() {
  db.forgetOldIps();
  db.auth.tidy();
}
tidy();
setInterval(tidy, 3_600_000).unref();

server.listen(PORT, HOST, () => console.log(`Stats on http://${HOST}:${PORT}/admin`));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.closeAllConnections();
    server.close(() => {
      db.close();
      process.exit(0);
    });
  });
}
