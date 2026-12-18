import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, test } from "vitest";
import EmbeddedPostgres, { type EmbeddedClient } from "embedded-postgres";
import {
  copyLegacyAssignments,
  financeTeamCodeDependencies,
  participationBackfillSql,
  type LegacyAssignment,
} from "@colonia/shared";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const backfill = participationBackfillSql(readFileSync(
  new URL("../../../prisma/migrations/20261217190000_participations_and_edition_access/migration.sql", import.meta.url),
  "utf8",
));

let database: EmbeddedPostgres | undefined;
let client: EmbeddedClient | undefined;
let databaseUrl = "";

function freePort() {
  return new Promise<number>((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function run(command: string, args: string[], env: NodeJS.ProcessEnv) {
  try {
    return execFileSync(command, args, { cwd: root, env, encoding: "utf8" });
  } catch (error) {
    const failure = error as { stdout?: string; stderr?: string; message?: string };
    throw new Error([failure.stderr, failure.stdout, failure.message].filter(Boolean).join("\n"));
  }
}

async function query(text: string, values: readonly unknown[] = []) {
  if (!client) throw new Error("Postgres de teste indisponível.");
  return client.query(text, values);
}

async function value(text: string, values: readonly unknown[] = []) {
  const result = await query(text, values);
  const row = result.rows[0] ?? {};
  return row.total ?? row.id ?? null;
}

async function count(text: string, values: readonly unknown[] = []) {
  return Number(await value(text, values));
}

async function rejected(runQuery: () => Promise<unknown>) {
  try {
    await runQuery();
  } catch (error) {
    const failure = error as { code?: string; message?: string };
    return { code: failure.code ?? "", message: failure.message ?? "" };
  }
  throw new Error("O banco deveria recusar esta operação.");
}

async function edition(name: string) {
  return String(await value(
    `INSERT INTO colonia.editions (id, year, name, start_date, end_date, age_reference_date, status)
     VALUES (gen_random_uuid(), 2091, $1, '2091-01-06', '2091-01-17', '2091-01-09', 'ACTIVE')
     RETURNING id AS id`,
    [name],
  ));
}

async function classroom(editionId: string, name: string, age: number) {
  return String(await value(
    `INSERT INTO colonia.classrooms (id, edition_id, name, age_group, min_age, max_age, capacity)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $4, 20)
     RETURNING id AS id`,
    [editionId, name, String(age), age],
  ));
}

async function team(editionId: string, name: string) {
  return String(await value(
    `INSERT INTO colonia.teams (id, edition_id, name) VALUES (gen_random_uuid(), $1, $2) RETURNING id AS id`,
    [editionId, name],
  ));
}

async function volunteer(name: string) {
  return String(await value(
    `INSERT INTO colonia.volunteers (id, full_name) VALUES (gen_random_uuid(), $1) RETURNING id AS id`,
    [name],
  ));
}

async function user(volunteerId: string, username: string) {
  return String(await value(
    `INSERT INTO colonia.users (id, volunteer_id, username, password_hash)
     VALUES (gen_random_uuid(), $1, $2, 'hash-de-teste')
     RETURNING id AS id`,
    [volunteerId, username],
  ));
}

async function assignment(row: LegacyAssignment) {
  await query(
    `INSERT INTO colonia.edition_assignments (edition_id, volunteer_id, role, team_id, classroom_id, active)
     VALUES ($1, $2, $3::colonia."Role", $4, $5, $6)`,
    [row.editionId, row.volunteerId, row.role, row.teamId, row.classroomId, row.active],
  );
}

function sortByVolunteer<T extends { volunteerId: string; editionId: string; classroomId?: string | null; teamId?: string | null; kind?: string }>(rows: T[]) {
  return [...rows].sort((left, right) =>
    `${left.editionId}:${left.volunteerId}:${left.kind ?? ""}:${left.classroomId ?? ""}:${left.teamId ?? ""}`.localeCompare(
      `${right.editionId}:${right.volunteerId}:${right.kind ?? ""}:${right.classroomId ?? ""}:${right.teamId ?? ""}`,
    ));
}

beforeAll(async () => {
  const port = await freePort();
  databaseUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/colonia`;
  const target = new URL(databaseUrl);
  if (target.hostname !== "127.0.0.1" || target.port !== String(port) || target.pathname !== "/colonia") {
    throw new Error("A migração de teste apontou para um destino que não é o Postgres efêmero.");
  }
  const parent = join(root, ".tmp-participation-test");
  mkdirSync(parent, { recursive: true });
  const databaseDir = mkdtempSync(join(parent, "pg-"));
  database = new EmbeddedPostgres({
    databaseDir,
    port,
    user: "postgres",
    password: "postgres",
    persistent: false,
    onLog: () => {},
    onError: () => {},
  });
  await database.initialise();
  await database.start();
  await database.createDatabase("colonia");
  const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: databaseUrl, MIGRATION_DATABASE_URL: databaseUrl };
  delete env.SHADOW_DATABASE_URL;
  const conferido = run(process.execPath, ["--input-type=module", "-e", [
    "import \"dotenv/config\";",
    "const url = new URL(process.env.MIGRATION_DATABASE_URL || \"\");",
    "if (url.hostname !== \"127.0.0.1\" || url.pathname !== \"/colonia\") { console.error(\"destino-recusado\"); process.exit(1); }",
    "console.log(\"destino-local\");",
  ].join("\n")], env);
  if (!conferido.includes("destino-local")) throw new Error("A migração não ficou restrita ao Postgres efêmero.");
  run(join(root, "node_modules", ".bin", "prisma"), ["migrate", "deploy"], env);
  client = database.getPgClient("colonia");
  await client.connect();
}, 180_000);

afterAll(async () => {
  await client?.end();
  await database?.stop();
}, 30_000);

test("a cópia preserva cada edição sem gravar permissão nem apagar o vínculo antigo", async () => {
  const sufixo = crypto.randomUUID().slice(0, 8);
  const edicaoA = await edition(`Participação A ${sufixo}`);
  const edicaoB = await edition(`Participação B ${sufixo}`);
  const salaA = await classroom(edicaoA, "10 anos", 10);
  const salaInativa = await classroom(edicaoA, "11 anos", 11);
  const salaB = await classroom(edicaoB, "6 anos", 6);
  const cozinha = await team(edicaoA, "Cozinha");
  const recreacao = await team(edicaoA, "Recreação");
  const financeiro = await team(edicaoA, "Financeiro");
  const coordenacao = await volunteer(`Coordenação ${sufixo}`);
  const coordenador = await volunteer(`Coordenador ${sufixo}`);
  const recreador = await volunteer(`Recreação ${sufixo}`);
  const financeiroPessoa = await volunteer(`Financeiro ${sufixo}`);
  const monitor = await volunteer(`Monitor ${sufixo}`);
  const monitorConta = await volunteer(`Monitor conta ${sufixo}`);
  const matriculas = await volunteer(`Matrículas ${sufixo}`);
  const inativo = await volunteer(`Inativo ${sufixo}`);
  const coordenacaoUser = await user(coordenacao, `coord-${sufixo}`);
  await user(coordenador, `sala-${sufixo}`);
  await user(recreador, `recreacao-${sufixo}`);
  await user(financeiroPessoa, `fin-${sufixo}`);
  await user(monitorConta, `monitor-${sufixo}`);
  await user(inativo, `inativo-${sufixo}`);
  const vinculos: LegacyAssignment[] = [
    { editionId: edicaoA, volunteerId: coordenacao, role: "COORDINATION", classroomId: null, teamId: null, teamName: null, active: true, hasUser: true },
    { editionId: edicaoA, volunteerId: coordenador, role: "CLASS_COORDINATOR", classroomId: salaA, teamId: null, teamName: null, active: true, hasUser: true },
    { editionId: edicaoA, volunteerId: recreador, role: "RECREATION", classroomId: null, teamId: recreacao, teamName: "Recreação", active: true, hasUser: true },
    { editionId: edicaoB, volunteerId: recreador, role: "CLASS_COORDINATOR", classroomId: salaB, teamId: null, teamName: null, active: true, hasUser: true },
    { editionId: edicaoA, volunteerId: financeiroPessoa, role: "FINANCE", classroomId: null, teamId: financeiro, teamName: "Financeiro", active: true, hasUser: true },
    { editionId: edicaoA, volunteerId: monitor, role: "MONITOR", classroomId: salaA, teamId: cozinha, teamName: "Cozinha", active: true, hasUser: false },
    { editionId: edicaoB, volunteerId: monitorConta, role: "MONITOR", classroomId: salaB, teamId: null, teamName: null, active: true, hasUser: true },
    { editionId: edicaoA, volunteerId: matriculas, role: "REGISTRATION", classroomId: null, teamId: null, teamName: null, active: true, hasUser: false },
    { editionId: edicaoA, volunteerId: inativo, role: "CLASS_COORDINATOR", classroomId: salaInativa, teamId: null, teamName: null, active: false, hasUser: true },
  ];
  for (const vinculo of vinculos) await assignment(vinculo);
  await query(
    `INSERT INTO colonia.edition_permissions (id, edition_id, volunteer_id, permission, scope_kind)
     VALUES (gen_random_uuid(), $1, $2, 'finance:read', 'ALL')`,
    [edicaoA, financeiroPessoa],
  );
  await query(
    `INSERT INTO colonia.sessions (token_hash, user_id, expires_at) VALUES ($1, $2, '2091-12-31T00:00:00Z')`,
    [`sessao-${sufixo}`, coordenacaoUser],
  );
  const permissoesAntes = await count("SELECT count(*)::int AS total FROM colonia.edition_permissions WHERE volunteer_id = $1", [financeiroPessoa]);
  const vinculosAntes = await count("SELECT count(*)::int AS total FROM colonia.edition_assignments WHERE edition_id = ANY($1::uuid[])", [[edicaoA, edicaoB]]);

  await query(backfill);

  const esperado = copyLegacyAssignments(vinculos);
  expect(esperado.conflicts).toEqual([]);
  const participacoes = sortByVolunteer((await query(
    `SELECT edition_id AS "editionId", volunteer_id AS "volunteerId", participation_function AS "participationFunction",
            classroom_id AS "classroomId", team_id AS "teamId", active
     FROM colonia.participations WHERE edition_id = ANY($1::uuid[])`,
    [[edicaoA, edicaoB]],
  )).rows.map((row) => ({
    editionId: String(row.editionId),
    volunteerId: String(row.volunteerId),
    participationFunction: String(row.participationFunction),
    classroomId: row.classroomId == null ? null : String(row.classroomId),
    teamId: row.teamId == null ? null : String(row.teamId),
    active: row.active === true,
  })));
  const acessos = sortByVolunteer((await query(
    `SELECT edition_id AS "editionId", volunteer_id AS "volunteerId", kind, active
     FROM colonia.edition_access WHERE edition_id = ANY($1::uuid[])`,
    [[edicaoA, edicaoB]],
  )).rows.map((row) => ({
    editionId: String(row.editionId),
    volunteerId: String(row.volunteerId),
    kind: String(row.kind),
    active: row.active === true,
  })));
  expect(participacoes).toEqual(sortByVolunteer(esperado.participations));
  expect(acessos).toEqual(sortByVolunteer(esperado.accesses));
  expect(await count("SELECT count(*)::int AS total FROM colonia.edition_permissions WHERE volunteer_id = $1", [financeiroPessoa])).toBe(permissoesAntes);
  expect(await count("SELECT count(*)::int AS total FROM colonia.edition_assignments WHERE edition_id = ANY($1::uuid[])", [[edicaoA, edicaoB]])).toBe(vinculosAntes);
  expect(await count("SELECT count(*)::int AS total FROM colonia.teams WHERE id = $1", [financeiro])).toBe(1);
  expect(await count("SELECT count(*)::int AS total FROM colonia.participations WHERE team_id = $1", [financeiro])).toBe(0);

  await query(backfill);
  expect(await count("SELECT count(*)::int AS total FROM colonia.participations WHERE edition_id = ANY($1::uuid[])", [[edicaoA, edicaoB]])).toBe(participacoes.length);
  expect(await count("SELECT count(*)::int AS total FROM colonia.edition_access WHERE edition_id = ANY($1::uuid[])", [[edicaoA, edicaoB]])).toBe(acessos.length);

  await query(
    `UPDATE colonia.edition_access
     SET active = false, revoked_at = CURRENT_TIMESTAMP
     WHERE edition_id = $1 AND active`,
    [edicaoA],
  );
  expect(await count("SELECT count(*)::int AS total FROM colonia.edition_access WHERE edition_id = $1 AND active", [edicaoA])).toBe(0);
  expect(await count("SELECT count(*)::int AS total FROM colonia.edition_access WHERE edition_id = $1 AND revoked_at IS NULL", [edicaoA])).toBe(0);
  expect(await count("SELECT count(*)::int AS total FROM colonia.edition_access WHERE edition_id = $1 AND active", [edicaoB])).toBe(2);
  expect(await count("SELECT count(*)::int AS total FROM colonia.users WHERE id = $1", [coordenacaoUser])).toBe(1);
  expect(await count("SELECT count(*)::int AS total FROM colonia.sessions WHERE token_hash = $1", [`sessao-${sufixo}`])).toBe(1);
  expect(await count("SELECT count(*)::int AS total FROM colonia.participations WHERE edition_id = $1", [edicaoA])).toBeGreaterThan(0);
  expect(await count("SELECT count(*)::int AS total FROM colonia.volunteers WHERE id = $1", [coordenacao])).toBe(1);
  const reativacao = await rejected(() => query(
    "UPDATE colonia.edition_access SET active = true WHERE edition_id = $1 AND volunteer_id = $2",
    [edicaoA, coordenacao],
  ));
  expect(reativacao.code).toBe("23514");
  await query(backfill);
  expect(await count(
    "SELECT count(*)::int AS total FROM colonia.edition_access WHERE edition_id = $1 AND volunteer_id = $2 AND active",
    [edicaoA, coordenacao],
  )).toBe(0);
});

test("o banco recusa destino inválido, segundo coordenador e participação no Financeiro", async () => {
  const sufixo = crypto.randomUUID().slice(0, 8);
  const edicaoA = await edition(`Restrição A ${sufixo}`);
  const edicaoB = await edition(`Restrição B ${sufixo}`);
  const sala = await classroom(edicaoA, "8 anos", 8);
  const salaB = await classroom(edicaoB, "9 anos", 9);
  const cozinha = await team(edicaoA, "Cozinha");
  const financeiro = await team(edicaoA, "Financeiro");
  const pessoa = await volunteer(`Pessoa ${sufixo}`);
  const apoio = await volunteer(`Apoio ${sufixo}`);
  const segundo = await volunteer(`Segundo ${sufixo}`);
  await query(
    `INSERT INTO colonia.participations (id, edition_id, volunteer_id, participation_function, classroom_id, active)
     VALUES (gen_random_uuid(), $1, $2, 'SUPPORT', $3, true)`,
    [edicaoA, pessoa, sala],
  );
  await query(
    `INSERT INTO colonia.participations (id, edition_id, volunteer_id, participation_function, team_id, active)
     VALUES (gen_random_uuid(), $1, $2, 'COORDINATOR', $3, true)`,
    [edicaoA, pessoa, cozinha],
  );
  await query(
    `INSERT INTO colonia.participations (id, edition_id, volunteer_id, participation_function, team_id, active)
     VALUES (gen_random_uuid(), $1, $2, 'VOLUNTEER', $3, true)`,
    [edicaoA, apoio, cozinha],
  );
  expect(await count("SELECT count(*)::int AS total FROM colonia.edition_access WHERE volunteer_id = $1", [pessoa])).toBe(0);
  expect(await count("SELECT count(*)::int AS total FROM colonia.edition_permissions WHERE volunteer_id = $1", [pessoa])).toBe(0);
  const coordenadorSala = await volunteer(`Coordenador da sala ${sufixo}`);
  const outraSala = await volunteer(`Outra sala ${sufixo}`);
  await query(
    `INSERT INTO colonia.participations (id, edition_id, volunteer_id, participation_function, classroom_id, active)
     VALUES (gen_random_uuid(), $1, $2, 'COORDINATOR', $3, true)`,
    [edicaoA, coordenadorSala, sala],
  );
  const segundoDaSala = await rejected(() => query(
    `INSERT INTO colonia.participations (id, edition_id, volunteer_id, participation_function, classroom_id, active)
     VALUES (gen_random_uuid(), $1, $2, 'COORDINATOR', $3, true)`,
    [edicaoA, outraSala, sala],
  ));
  expect(segundoDaSala.code).toBe("23505");
  expect(segundoDaSala.message).toContain("participations_one_active_classroom_coordinator");
  const outroCoordenador = await rejected(() => query(
    `INSERT INTO colonia.participations (id, edition_id, volunteer_id, participation_function, team_id, active)
     VALUES (gen_random_uuid(), $1, $2, 'COORDINATOR', $3, true)`,
    [edicaoA, segundo, cozinha],
  ));
  expect(outroCoordenador.code).toBe("23505");
  expect(outroCoordenador.message).toContain("participations_one_active_team_coordinator");
  await query("UPDATE colonia.participations SET active = false WHERE volunteer_id = $1 AND team_id = $2", [pessoa, cozinha]);
  await query(
    `INSERT INTO colonia.participations (id, edition_id, volunteer_id, participation_function, team_id, active)
     VALUES (gen_random_uuid(), $1, $2, 'COORDINATOR', $3, true)`,
    [edicaoA, segundo, cozinha],
  );
  const repetida = await rejected(() => query(
    `INSERT INTO colonia.participations (id, edition_id, volunteer_id, participation_function, team_id, active)
     VALUES (gen_random_uuid(), $1, $2, 'MONITOR', $3, true)`,
    [edicaoA, apoio, cozinha],
  ));
  expect(repetida.code).toBe("23505");
  expect(repetida.message).toContain("participations_volunteer_team_key");
  const semDestino = await rejected(() => query(
    `INSERT INTO colonia.participations (id, edition_id, volunteer_id, participation_function, active)
     VALUES (gen_random_uuid(), $1, $2, 'VOLUNTEER', true)`,
    [edicaoA, segundo],
  ));
  expect(semDestino.code).toBe("23514");
  const doisDestinos = await rejected(() => query(
    `INSERT INTO colonia.participations (id, edition_id, volunteer_id, participation_function, classroom_id, team_id, active)
     VALUES (gen_random_uuid(), $1, $2, 'VOLUNTEER', $3, $4, true)`,
    [edicaoA, segundo, sala, cozinha],
  ));
  expect(doisDestinos.code).toBe("23514");
  const outraEdicao = await rejected(() => query(
    `INSERT INTO colonia.participations (id, edition_id, volunteer_id, participation_function, classroom_id, active)
     VALUES (gen_random_uuid(), $1, $2, 'VOLUNTEER', $3, true)`,
    [edicaoA, segundo, salaB],
  ));
  expect(outraEdicao.code).toBe("23503");
  const equipeFinanceira = await rejected(() => query(
    `INSERT INTO colonia.participations (id, edition_id, volunteer_id, participation_function, team_id, active)
     VALUES (gen_random_uuid(), $1, $2, 'VOLUNTEER', $3, true)`,
    [edicaoA, segundo, financeiro],
  ));
  expect(equipeFinanceira.code).toBe("23514");
  expect(equipeFinanceira.message).toContain("financeiro_nao_e_equipe");
  await user(pessoa, `pessoa-${sufixo}`);
  const segundaConta = await rejected(() => user(pessoa, `outra-${sufixo}`));
  expect(segundaConta.code).toBe("23505");
});

test("dois coordenadores ativos interrompem a cópia sem gravar o lote", async () => {
  const antesParticipacoes = await count("SELECT count(*)::int AS total FROM colonia.participations");
  const antesAcessos = await count("SELECT count(*)::int AS total FROM colonia.edition_access");
  await query("BEGIN");
  try {
    const sufixo = crypto.randomUUID().slice(0, 8);
    const edicaoId = await edition(`Conflito ${sufixo}`);
    const cozinha = await team(edicaoId, "Cozinha");
    const primeira = await volunteer(`Primeira ${sufixo}`);
    const segunda = await volunteer(`Segunda ${sufixo}`);
    await user(primeira, `primeira-${sufixo}`);
    await user(segunda, `segunda-${sufixo}`);
    await assignment({ editionId: edicaoId, volunteerId: primeira, role: "KITCHEN", classroomId: null, teamId: cozinha, teamName: "Cozinha", active: true, hasUser: true });
    await assignment({ editionId: edicaoId, volunteerId: segunda, role: "KITCHEN", classroomId: null, teamId: cozinha, teamName: "Cozinha", active: true, hasUser: true });
    const falha = await rejected(() => query(backfill));
    expect(falha.message).toContain("participacao_coordenador_duplicado");
  } finally {
    await query("ROLLBACK");
  }
  expect(await count("SELECT count(*)::int AS total FROM colonia.participations")).toBe(antesParticipacoes);
  expect(await count("SELECT count(*)::int AS total FROM colonia.edition_access")).toBe(antesAcessos);
});

test("a presença continua uma por pessoa, edição e dia, e a equipe antiga permanece", async () => {
  const presenca = await query(
    `SELECT pg_get_constraintdef(oid) AS definicao
     FROM pg_constraint
     WHERE conrelid = 'colonia.staff_attendance'::regclass AND contype = 'p'`,
  );
  const definicao = String(presenca.rows[0]?.definicao ?? "");
  expect(definicao).toContain("edition_id");
  expect(definicao).toContain("volunteer_id");
  expect(definicao).toContain("date");
  expect(await value("SELECT to_regclass('colonia.edition_assignments') AS id")).toBe("colonia.edition_assignments");
  expect(await value("SELECT to_regclass('colonia.edition_permissions') AS id")).toBe("colonia.edition_permissions");
});

test("o relatório da equipe Financeiro consulta dependências e não remove a equipe", async () => {
  const sufixo = crypto.randomUUID().slice(0, 8);
  const edicaoId = await edition(`Dependência ${sufixo}`);
  const financeiro = await team(edicaoId, "Financeiro");
  const pessoa = await volunteer(`Dependência ${sufixo}`);
  await assignment({ editionId: edicaoId, volunteerId: pessoa, role: "FINANCE", classroomId: null, teamId: financeiro, teamName: "Financeiro", active: true, hasUser: false });
  const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: databaseUrl, MIGRATION_DATABASE_URL: databaseUrl };
  delete env.SHADOW_DATABASE_URL;
  const saida = run(join(root, "node_modules", ".bin", "tsx"), ["scripts/dependencias-equipe-financeiro.ts"], env);
  const bloco = saida.split("equipe ").find((parte) => parte.startsWith(`id=${financeiro}`));
  expect(bloco).toBeTruthy();
  expect(bloco).toContain("edition_assignments=1");
  expect(bloco).toContain("participations=0");
  expect(saida).toContain("bloqueio_de_dados=sim");
  expect(saida).toContain("codigo_operacional=nao");
  expect(saida).toContain("remocao_nao_executada");
  for (const linha of financeTeamCodeDependencies) expect(saida).toContain(linha);
  expect(await count("SELECT count(*)::int AS total FROM colonia.teams WHERE id = $1", [financeiro])).toBe(1);
  expect(await count("SELECT count(*)::int AS total FROM colonia.edition_assignments WHERE team_id = $1", [financeiro])).toBe(1);
});
