import { DatabaseSync } from "node:sqlite";

const DAY = 86_400_000;
/** IP addresses are personal data: they are erased after this long. */
export const IP_DAYS = 90;

export function openDb(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY,
      at INTEGER NOT NULL,       -- milliseconds
      type TEXT NOT NULL,        -- visit, player or review
      visitor TEXT NOT NULL,     -- random id kept in the browser
      ip TEXT,
      country TEXT,
      device TEXT NOT NULL,
      username TEXT,             -- Chess.com account in use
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

  const [summary] = all(
    `SELECT COUNT(DISTINCT visitor) AS visitors,
            COALESCE(SUM(type = 'visit'), 0) AS visits,
            COALESCE(SUM(type = 'review'), 0) AS reviews
     FROM events WHERE at >= ?`, since);
  // Came back: seen on more than one day, counting days before this period.
  const [{ back }] = all(
    `SELECT COUNT(*) AS back FROM (
       SELECT visitor FROM events WHERE visitor IN (SELECT visitor FROM events WHERE at >= ?)
       GROUP BY visitor HAVING COUNT(DISTINCT date(${local})) > 1)`, since);
  const [{ active }] = all("SELECT COUNT(DISTINCT visitor) AS active FROM events WHERE at >= ?", now - 30 * 60_000);

  const byDay = new Map(
    all(`SELECT date(${local}) AS day, COUNT(DISTINCT visitor) AS visitors, SUM(type = 'review') AS reviews
         FROM events WHERE at >= ? GROUP BY day`, since).map((row) => [row.day, row]));
  const byHour = new Map(
    all(`SELECT CAST(strftime('%H', ${local}) AS INTEGER) AS hour, COUNT(DISTINCT visitor || date(${local})) AS visitors
         FROM events WHERE at >= ? GROUP BY hour`, since).map((row) => [row.hour, row.visitors]));

  return {
    summary: { ...summary, returning: back, active },
    days: Array.from({ length: days }, (_, i) => {
      const day = new Date(since - shift + i * DAY).toISOString().slice(0, 10);
      return { day, visitors: byDay.get(day)?.visitors ?? 0, reviews: byDay.get(day)?.reviews ?? 0 };
    }),
    hours: Array.from({ length: 24 }, (_, hour) => ({ hour, visitors: byHour.get(hour) ?? 0 })),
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
