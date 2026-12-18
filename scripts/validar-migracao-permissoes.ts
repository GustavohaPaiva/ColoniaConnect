import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { legacyMigrationRows } from "@colonia/shared";

const bruto = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL || "";
const url = new URL(bruto || "http://invalid");
if (!["localhost", "127.0.0.1"].includes(url.hostname)) {
  console.error("A validação da migração só aceita localhost.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: bruto });
await client.connect();
const suffix = randomUUID().slice(0, 8);
try {
  const tabela = await client.query("SELECT to_regclass('colonia.edition_permissions') AS nome");
  if (!tabela.rows[0]?.nome) throw new Error("A tabela colonia.edition_permissions não existe neste banco local.");

  const edition = await client.query(
    `INSERT INTO colonia.editions (id, year, name, start_date, end_date, age_reference_date, status)
     VALUES (gen_random_uuid(), 2090, $1, '2090-01-01', '2090-12-31', '2090-01-16', 'ACTIVE')
     RETURNING id`,
    [`Validação ${suffix}`],
  );
  const editionId = edition.rows[0].id as string;
  const roles = [...new Set(legacyMigrationRows().map((row) => row.role))];
  const pessoas = new Map<string, string>();
  for (const role of ["COORDINATION", ...roles]) {
    const volunteer = await client.query(
      `INSERT INTO colonia.volunteers (id, full_name) VALUES (gen_random_uuid(), $1) RETURNING id`,
      [`Validação ${role} ${suffix}`],
    );
    const volunteerId = volunteer.rows[0].id as string;
    pessoas.set(role, volunteerId);
    await client.query(
      `INSERT INTO colonia.edition_assignments (edition_id, volunteer_id, role) VALUES ($1, $2, $3::colonia."Role")`,
      [editionId, volunteerId, role],
    );
  }

  const sql = readFileSync(new URL("../prisma/migrations/20261216210000_edition_permissions/migration.sql", import.meta.url), "utf8");
  const backfill = sql.slice(sql.indexOf('INSERT INTO "colonia"."edition_permissions"')).trim().replace(/;$/, "");
  await client.query(backfill);

  const copiadas = await client.query(
    `SELECT assignment.role::text AS role, permission.permission, permission.scope_kind
     FROM colonia.edition_permissions AS permission
     JOIN colonia.edition_assignments AS assignment
       ON assignment.edition_id = permission.edition_id AND assignment.volunteer_id = permission.volunteer_id
     WHERE permission.edition_id = $1 AND assignment.role::text <> 'COORDINATION'`,
    [editionId],
  );
  const obtido = copiadas.rows.map((row) => `${row.role}|${row.permission}|${row.scope_kind}`).sort();
  const esperado = legacyMigrationRows().map((row) => `${row.role}|${row.permission}|${row.scope}`).sort();
  if (obtido.join("\n") !== esperado.join("\n")) {
    throw new Error("A cópia da migração não reproduz a matriz anterior.");
  }
  const coordenacao = await client.query(
    "SELECT count(*)::int AS total FROM colonia.edition_permissions WHERE volunteer_id = $1",
    [pessoas.get("COORDINATION")],
  );
  if (coordenacao.rows[0].total !== 0) throw new Error("A coordenação geral recebeu linhas gravadas.");

  const novo = await client.query(
    `INSERT INTO colonia.volunteers (id, full_name) VALUES (gen_random_uuid(), $1) RETURNING id`,
    [`Novo ${suffix}`],
  );
  await client.query(
    `INSERT INTO colonia.edition_assignments (edition_id, volunteer_id, role) VALUES ($1, $2, 'CLASS_COORDINATOR'::colonia."Role")`,
    [editionId, novo.rows[0].id],
  );
  const depois = await client.query(
    "SELECT count(*)::int AS total FROM colonia.edition_permissions WHERE volunteer_id = $1",
    [novo.rows[0].id],
  );
  if (depois.rows[0].total !== 0) throw new Error("Um vínculo criado depois da cópia recebeu permissões automáticas.");

  const parcial = await client.query(
    `INSERT INTO colonia.volunteers (id, full_name) VALUES (gen_random_uuid(), $1) RETURNING id`,
    [`Parcial ${suffix}`],
  );
  await client.query(
    `INSERT INTO colonia.edition_assignments (edition_id, volunteer_id, role) VALUES ($1, $2, 'KITCHEN'::colonia."Role")`,
    [editionId, parcial.rows[0].id],
  );
  await client.query(
    `INSERT INTO colonia.edition_permissions (id, edition_id, volunteer_id, permission, scope_kind)
     VALUES (gen_random_uuid(), $1, $2, 'schedule:read', 'OWN')`,
    [editionId, parcial.rows[0].id],
  );
  await client.query(backfill);
  const mantida = await client.query(
    "SELECT permission, scope_kind FROM colonia.edition_permissions WHERE volunteer_id = $1",
    [parcial.rows[0].id],
  );
  if (mantida.rows.length !== 1 || mantida.rows[0].permission !== "schedule:read" || mantida.rows[0].scope_kind !== "OWN") {
    throw new Error("A cópia ampliou uma seleção já gravada.");
  }
  console.log(`migracao-permissoes-ok ${roles.length} cargos copiados; novos vínculos permaneceram na seleção gravada`);
} finally {
  await client.end();
}
