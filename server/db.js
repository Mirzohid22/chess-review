import { DatabaseSync } from "node:sqlite";
import { openAuth } from "./auth.js";

const DAY = 86_400_000;
/** IP addresses are personal data: they are erased after this long. */
export const IP_DAYS = 90;

export function openDb(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY,
      at INTEGER NOT NULL,       -- milliseconds
      type TEXT NOT NULL,        -- visit, player or review
      visitor TEXT NOT NULL,     -- random id kept in the browser
      ip TEXT,
      country TEXT,
      device TEXT NOT NULL,
      username TEXT,             -- Account in use, with "lichess:" in front if it is there
      typed INTEGER NOT NULL,    -- 1 if they typed it, 0 if picked from the list
      referrer TEXT
    );
    CREATE INDEX IF NOT EXISTS events_at ON events (at);
    CREATE INDEX IF NOT EXISTS events_visitor ON events (visitor, at);
  `);

  const insert = db.prepare(`
    INSERT INTO events (at, type, visitor, ip, country, device, username, typed, referrer)
    VALUES (:at, :type, :visitor, :ip, :country, :device, :username, :typed, :referrer)`);

  return {
    auth: openAuth(db),
    add: (event) => insert.run(event),
    forgetOldIps: (now = Date.now()) =>
      db.prepare("UPDATE events SET ip = NULL WHERE ip IS NOT NULL AND at < ?").run(now - IP_DAYS * DAY),
    stats: (days, offset, now = Date.now()) => stats(db, days, offset, now),
    close: () => db.close(),
  };
}

/** `offset` is the reader's Date.getTimezoneOffset(), so days and hours are theirs. */
function stats(db, days, offset, now) {
  const shift = offset * 60_000;
  const since = Math.floor((now - shift) / DAY) * DAY + shift - (days - 1) * DAY;
  const local = `(at - ${shift}) / 1000, 'unixepoch'`;
  const all = (sql, ...args) => db.prepare(sql).all(...args);

  const count = (from, to) => all(
    `SELECT COUNT(DISTINCT visitor) AS visitors,
            COALESCE(SUM(type = 'visit'), 0) AS visits,
            COALESCE(SUM(type = 'review'), 0) AS reviews,
            COUNT(DISTINCT CASE WHEN username IS NOT NULL THEN visitor END) AS players,
            COUNT(DISTINCT CASE WHEN type = 'review' THEN visitor END) AS reviewers
     FROM events WHERE at >= ? AND at <= ?`, from, to)[0];
  // Came back: seen on more than one day, counting days before this period.
  const [{ back }] = all(
    `SELECT COUNT(*) AS back FROM (
       SELECT visitor FROM events WHERE visitor IN (SELECT visitor FROM events WHERE at >= ?)
       GROUP BY visitor HAVING COUNT(DISTINCT date(${local})) > 1)`, since);
  const [{ active }] = all("SELECT COUNT(DISTINCT visitor) AS active FROM events WHERE at >= ?", now - 30 * 60_000);
  const [{ first }] = all("SELECT MIN(at) AS first FROM events");

  // One day is drawn by the hour, up to now; longer periods by the day.
  const hourly = days === 1;
  const step = hourly ? DAY / 24 : DAY;
  const steps = new Map(
    all(`SELECT (at - ${since}) / ${step} AS step, COUNT(DISTINCT visitor) AS visitors,
                SUM(type = 'visit') AS visits, SUM(type = 'review') AS reviews
         FROM events WHERE at >= ? GROUP BY step`, since).map((row) => [row.step, row]));

  // A week at least, so that every weekday has a row.
  const heatDays = Math.max(7, days);
  const heatSince = since - (heatDays - days) * DAY;

  return {
    summary: { ...count(since, now), returning: back, active },
    // The same stretch of time just before, or null if counting began later.
    previous: first !== null && first < since - days * DAY + DAY ? count(since - days * DAY, now - days * DAY) : null,
    hourly,
    timeline: Array.from({ length: Math.floor((now - since) / step) + 1 }, (_, i) => {
      const { visitors = 0, visits = 0, reviews = 0 } = steps.get(i) ?? {};
      return { at: since + i * step, visitors, visits, reviews };
    }),
    heatDays,
    heat: all(
      `SELECT CAST(strftime('%w', ${local}) AS INTEGER) AS weekday, CAST(strftime('%H', ${local}) AS INTEGER) AS hour,
              COUNT(DISTINCT visitor || date(${local})) AS visitors
       FROM events WHERE at >= ? GROUP BY weekday, hour`, heatSince),
    countries: all(
      `SELECT country, COUNT(DISTINCT visitor) AS visitors, SUM(type = 'review') AS reviews
       FROM events WHERE at >= ? GROUP BY country ORDER BY visitors DESC, reviews DESC LIMIT 50`, since),
    devices: all(
      `SELECT device, COUNT(DISTINCT visitor) AS visitors
       FROM events WHERE at >= ? GROUP BY device ORDER BY visitors DESC`, since),
    referrers: all(
      `SELECT referrer, COUNT(DISTINCT visitor) AS visitors
       FROM events WHERE at >= ? AND referrer IS NOT NULL GROUP BY referrer ORDER BY visitors DESC LIMIT 20`, since),
    // Typed names first: those are more likely to be the visitor's own account.
    accounts: all(
      `SELECT MAX(username) AS username, COUNT(DISTINCT CASE WHEN EXISTS (
                SELECT 1 FROM events t
                WHERE t.visitor = e.visitor AND t.typed AND lower(t.username) = lower(e.username)
              ) THEN visitor END) AS typed,
              COUNT(DISTINCT visitor) AS visitors, SUM(type = 'review') AS reviews, MAX(at) AS last
       FROM events e WHERE at >= ? AND username IS NOT NULL
       GROUP BY lower(username) ORDER BY typed DESC, visitors DESC, reviews DESC LIMIT 100`, since),
    ips: all(
      `SELECT ip, MAX(country) AS country, COUNT(DISTINCT visitor) AS visitors, SUM(type = 'visit') AS visits,
              SUM(type = 'review') AS reviews, MAX(at) AS last
       FROM events WHERE at >= ? AND ip IS NOT NULL GROUP BY ip ORDER BY reviews DESC, visits DESC LIMIT 100`, since),
    recent: all(
      `SELECT at, type, ip, country, device, username FROM events WHERE at >= ? ORDER BY at DESC LIMIT 100`, since),
  };
}
