import { assertLocalPostgresUrl } from "@colonia/shared";
import pg from "pg";
import { aplicarAjusteEdicao2027 } from "../apps/api/src/ajuste-edicao-2027.ts";

const bruto = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL || "";
assertLocalPostgresUrl(bruto);

const client = new pg.Client({ connectionString: bruto });
await client.connect();
try {
  const linhas = await aplicarAjusteEdicao2027({
    query: (text, values) => client.query(text, values),
  });
  for (const linha of linhas) console.log(linha);
  console.log("ajuste_concluido");
} finally {
  await client.end();
}
