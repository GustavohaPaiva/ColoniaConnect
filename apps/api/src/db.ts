import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/client.js";

function sslMode(connectionString: string) {
  const url = new URL(connectionString);
  const mode = url.searchParams.get("sslmode");
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (mode === "disable" || (local && mode !== "require" && mode !== "verify-full" && mode !== "verify-ca")) return false;
  return { rejectUnauthorized: true } as const;
}

export function connectDatabase(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error("Configure DATABASE_URL no arquivo .env.");
  return new PrismaClient({
    adapter: new PrismaPg(
      { connectionString, max: 5, ssl: sslMode(connectionString) },
      { schema: "colonia" },
    ),
  });
}
