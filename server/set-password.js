// Sets the admin password from standard input: printf '%s' "$password" | node set-password.js
import { fileURLToPath } from "node:url";
import { openDb } from "./db.js";

let password = "";
for await (const chunk of process.stdin.setEncoding("utf8")) password += chunk;

const db = openDb(process.env.DB ?? fileURLToPath(new URL("./stats.db", import.meta.url)));
try {
  await db.auth.setPassword(password.replace(/\r?\n$/, ""));
  console.log("Admin password saved.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  db.close();
}
