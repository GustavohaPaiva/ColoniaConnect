import { existsSync } from "node:fs";
import EmbeddedPostgres from "embedded-postgres";

const port = Number(process.env.LOCAL_PG_PORT ?? 55432);
const database = new EmbeddedPostgres({
  databaseDir: new URL("../.tmp-pg/", import.meta.url).pathname,
  user: "postgres",
  password: "postgres",
  port,
  persistent: true,
  onLog: () => {},
  onError: (error) => console.error(error),
});
const dataDir = new URL("../.tmp-pg/PG_VERSION", import.meta.url);
if (!existsSync(dataDir.pathname)) await database.initialise();
await database.start();
for (const name of ["colonia", "shadow"]) {
  try { await database.createDatabase(name); } catch { /* already created */ }
}
console.log(`local-postgres-ready ${port}`);
setInterval(() => {}, 1 << 30);
