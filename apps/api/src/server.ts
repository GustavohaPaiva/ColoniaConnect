import { createApp } from "./app.js";
import { connectDatabase } from "./db.js";

const database = connectDatabase();
const app = await createApp(database, process.env.APP_ORIGIN ?? "http://localhost:5173");
app.addHook("onClose", () => database.$disconnect());
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => void app.close());
}
try {
  await app.listen({ host: process.env.HOST ?? "127.0.0.1", port: Number(process.env.PORT ?? 3001) });
} catch (error) {
  app.log.error(error);
  await app.close();
  process.exitCode = 1;
}
