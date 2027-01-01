// The admin page's password and sessions. Only hashes are stored.
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const MINUTE = 60_000;
export const SESSION_DAYS = 7;
export const MIN_PASSWORD = 10;
const MAX_FAILURES = 5;
const LOCK = 15 * MINUTE;
/** Each check takes about 32 MB, so they run one at a time and few may wait. */
const MAX_WAITING = 4;

const derive = promisify(scrypt);
const hash = (password, salt) => derive(password, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 2 ** 26 });
const digest = (token) => createHash("sha256").update(token).digest("hex");

/** One IPv6 customer usually holds a whole /64, so count that as one address. */
const source = (ip) => (ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip);

export function openAuth(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin (id INTEGER PRIMARY KEY CHECK (id = 1), salt BLOB NOT NULL, hash BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);`);
  const failures = new Map();
  let queue = Promise.resolve();
  let waiting = 0;

  const check = async (password) => {
    const admin = db.prepare("SELECT salt, hash FROM admin").get();
    return Boolean(admin) && timingSafeEqual(await hash(password, admin.salt), admin.hash);
  };

  return {
    /** Also signs everyone out. */
    async setPassword(password) {
      if (password.length < MIN_PASSWORD) throw new Error(`Use at least ${MIN_PASSWORD} characters.`);
      const salt = randomBytes(16);
      const hashed = await hash(password, salt);
      db.prepare("INSERT OR REPLACE INTO admin (id, salt, hash) VALUES (1, ?, ?)").run(salt, hashed);
      db.exec("DELETE FROM sessions");
    },

    hasPassword: () => Boolean(db.prepare("SELECT 1 FROM admin").get()),

    /** Resolves to a session token, or to why not: "wrong" or "wait". */
    async login(password, ip, now = Date.now()) {
      const key = source(ip);
      const failed = failures.get(key);
      if (failed && failed.until <= now) failures.delete(key);
      else if (failed?.count >= MAX_FAILURES) return { error: "wait" };
      if (waiting >= MAX_WAITING) return { error: "wait" };

      // Counted before checking, so that parallel guesses can't slip past.
      failures.set(key, { count: (failures.get(key)?.count ?? 0) + 1, until: now + LOCK });
      waiting++;
      const checked = queue.then(() => check(password));
      queue = checked.catch(() => {});
      let right;
      try {
        right = await checked;
      } finally {
        waiting--;
      }
      if (!right) return { error: "wrong" };
      failures.delete(key);
      const token = randomBytes(32).toString("base64url");
      db.prepare("INSERT INTO sessions (token, expires) VALUES (?, ?)").run(digest(token), now + SESSION_DAYS * 1440 * MINUTE);
      return { token };
    },

    isSignedIn: (token, now = Date.now()) =>
      Boolean(token && db.prepare("SELECT 1 FROM sessions WHERE token = ? AND expires > ?").get(digest(token), now)),

    logout: (token) => token && db.prepare("DELETE FROM sessions WHERE token = ?").run(digest(token)),

    tidy(now = Date.now()) {
      db.prepare("DELETE FROM sessions WHERE expires <= ?").run(now);
      for (const [key, { until }] of failures) if (until <= now) failures.delete(key);
    },
  };
}
