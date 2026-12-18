import {
  assertLocalPostgresUrl,
  financeTeamCodeDependencies,
  financeTeamDependencyCountSql,
  financeTeamDependencySources,
} from "@colonia/shared";
import pg from "pg";

const bruto = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL || "";
assertLocalPostgresUrl(bruto);

const client = new pg.Client({ connectionString: bruto });
await client.connect();
try {
  const nomes = financeTeamDependencySources.map((source) => source.table);
  const existentes = await client.query(
    `SELECT c.relname AS nome
     FROM pg_class AS c
     JOIN pg_namespace AS n ON n.oid = c.relnamespace
     WHERE n.nspname = 'colonia' AND c.relkind = 'r' AND c.relname = ANY($1::text[])`,
    [nomes],
  );
  const tabelas = existentes.rows.map((row) => String(row.nome));
  const equipes = await client.query(
    `SELECT id, edition_id, name
     FROM colonia.teams
     WHERE lower(btrim(name)) = 'financeiro'
     ORDER BY edition_id, id`,
  );
  if (equipes.rows.length === 0) console.log("nenhuma_equipe_financeiro");
  const sql = financeTeamDependencyCountSql(tabelas);
  for (const equipe of equipes.rows) {
    console.log(`equipe id=${equipe.id} edicao=${equipe.edition_id} nome=${equipe.name}`);
    if (tabelas.length === 0) {
      console.log("bloqueio_de_dados=nao");
      continue;
    }
    const contagem = await client.query(sql, [equipe.id]);
    const linha = contagem.rows[0] as Record<string, unknown>;
    let bloqueada = false;
    for (const source of financeTeamDependencySources) {
      const valor = tabelas.includes(source.table) ? Number(linha[source.table] ?? 0) : "ausente";
      if (typeof valor === "number" && valor > 0) bloqueada = true;
      console.log(`  ${source.table}=${valor}`);
    }
    console.log(`bloqueio_de_dados=${bloqueada ? "sim" : "nao"}`);
  }
  for (const linha of financeTeamCodeDependencies) console.log(`codigo: ${linha}`);
  console.log("codigo_operacional=nao");
  console.log("remocao_nao_executada");
} finally {
  await client.end();
}
