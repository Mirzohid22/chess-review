// Counts visits and shows them at /admin. nginx sits in front: it asks for the
// admin password, limits request rates, and passes the visitor's address on.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import maxmind from "maxmind";
import { openDb } from "./db.js";

const PORT = Number(process.env.PORT ?? 3500);
const HOST = process.env.HOST ?? "127.0.0.1";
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
  const ip = String(req.headers["x-real-ip"] ?? req.socket.remoteAddress).replace(/^::ffff:/, "");
  return {
    at: Date.now(),
    type: body.type,
    visitor: body.visitor,
    ip,
    country: maxmind.validate(ip) ? countries.get(ip)?.country_code ?? null : null,
    device: /iPad|Tablet/i.test(agent) ? "Tablet" : /Mobi|Android/i.test(agent) ? "Phone" : "Computer",
    username: text(body.username, /^[\w-]{2,30}$/),
    typed: body.typed === true ? 1 : 0,
    referrer: text(body.referrer, /^[a-z0-9.-]{3,100}$/),
  };
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const send = (status, type, body) =>
    res
      .writeHead(status, {
        "Content-Type": type,
        "Cache-Control": "no-store",
        "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'",
      })
      .end(body);
  try {
    if (req.method === "POST" && url.pathname === "/api/event") {
      const event = toEvent(await readBody(req).catch(() => null), req);
      if (event) db.add(event);
      return res.writeHead(event ? 204 : 400).end();
    }
    if (req.method !== "GET") return res.writeHead(405).end();
    if (url.pathname === "/admin/api/stats") {
      const days = Number(url.searchParams.get("days"));
      const offset = Number(url.searchParams.get("offset"));
      if (!RANGES.includes(days) || !Number.isInteger(offset) || Math.abs(offset) > 900) return res.writeHead(400).end();
      return send(200, "application/json", JSON.stringify(db.stats(days, offset)));
    }
    const file = FILES[url.pathname.replace(/\/$/, "")];
    if (!file) return res.writeHead(404).end();
    return send(200, file[1], await readFile(path(`./public/${file[0]}`)));
  } catch (error) {
    console.error(error);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});

db.forgetOldIps();
setInterval(() => db.forgetOldIps(), 3_600_000).unref();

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
