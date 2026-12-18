import {
  ageOn,
  financeTeamDependencyCountSql,
  financeTeamDependencySources,
  isoDate,
  planFinanceTeamRemoval,
  planFiveYearClassroom,
} from "@colonia/shared";

type Linha = Record<string, unknown>;

export type ConsultaSql = {
  query: (text: string, values?: unknown[]) => Promise<{ rows: ReadonlyArray<Linha>; rowCount?: number | null }>;
};

function numero(value: unknown) {
  return Number(value ?? 0);
}

function dataIso(value: unknown) {
  if (value instanceof Date) return isoDate(value);
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  throw new Error("Data inválida no ajuste da edição 2027.");
}

function texto(error: unknown) {
  return error instanceof Error ? error.message : "";
}

/**
 * Corrige a turma "5 anos" da edição 2027 para a faixa 5–5 e remove a equipe
 * Financeiro dessa edição quando ela não tem dependências.
 * Recusa endereço que não seja loopback antes de gravar. Não mexe em outro ano.
 */
export async function aplicarAjusteEdicao2027(banco: ConsultaSql) {
  const linhas: string[] = [];
  const rede = await banco.query("SELECT COALESCE(host(inet_server_addr()), '127.0.0.1') AS host");
  const host = String(rede.rows[0]?.host ?? "");
  if (host !== "127.0.0.1" && host !== "::1") {
    throw new Error("O ajuste da edição 2027 só roda em Postgres local.");
  }

  await banco.query("BEGIN");
  try {
    const edicoes = await banco.query("SELECT id FROM colonia.editions WHERE year = 2027");
    if (!edicoes.rows.length) linhas.push("nenhuma_edicao_2027");

    const turmas = await banco.query(
      `SELECT c.id, c.name, c.min_age, c.max_age, e.age_reference_date
       FROM colonia.classrooms AS c
       JOIN colonia.editions AS e ON e.id = c.edition_id
       WHERE e.year = 2027 AND lower(btrim(c.name)) = '5 anos'
       ORDER BY c.id`,
    );
    for (const turma of turmas.rows) {
      const matriculas = await banco.query(
        `SELECT ch.birth_date
         FROM colonia.enrollments AS en
         JOIN colonia.children AS ch ON ch.id = en.child_id
         WHERE en.classroom_id = $1
           AND en.status IN ('CONFIRMED', 'RESERVED', 'WAITLISTED')`,
        [turma.id],
      );
      const ages = matriculas.rows.map((row) => ageOn(dataIso(row.birth_date), dataIso(turma.age_reference_date)));
      const plano = planFiveYearClassroom({
        name: String(turma.name),
        minAge: turma.min_age == null ? null : numero(turma.min_age),
        maxAge: turma.max_age == null ? null : numero(turma.max_age),
        ages,
      });
      if (plano.action !== "update") {
        linhas.push(`turma_5_anos=${plano.action === "skip" ? plano.reason : "recusada"} id=${turma.id}`);
        continue;
      }
      await banco.query("SAVEPOINT ajuste_turma");
      try {
        const atualizada = await banco.query(
          `UPDATE colonia.classrooms
           SET min_age = 5, max_age = 5, age_group = '5'
           WHERE id = $1
             AND edition_id IN (SELECT id FROM colonia.editions WHERE year = 2027)
             AND (min_age IS DISTINCT FROM 5 OR max_age IS DISTINCT FROM 5 OR age_group IS DISTINCT FROM '5')`,
          [turma.id],
        );
        await banco.query("RELEASE SAVEPOINT ajuste_turma");
        linhas.push(`turma_5_anos=ajustada id=${turma.id} linhas=${atualizada.rowCount ?? 0}`);
      } catch (error) {
        await banco.query("ROLLBACK TO SAVEPOINT ajuste_turma");
        const motivo = texto(error).includes("faixa_etaria_sobreposta") ? "faixa_etaria_sobreposta" : "erro_de_banco";
        linhas.push(`turma_5_anos=recusada id=${turma.id} motivo=${motivo}`);
      }
    }

    const equipes = await banco.query(
      `SELECT t.id
       FROM colonia.teams AS t
       JOIN colonia.editions AS e ON e.id = t.edition_id
       WHERE e.year = 2027 AND lower(btrim(t.name)) = 'financeiro'
       ORDER BY t.id`,
    );
    if (!equipes.rows.length) linhas.push("nenhuma_equipe_financeiro_2027");
    const tabelas = financeTeamDependencySources.map((source) => source.table);
    const existentes = await banco.query(
      `SELECT c.relname AS nome
       FROM pg_class AS c
       JOIN pg_namespace AS n ON n.oid = c.relnamespace
       WHERE n.nspname = 'colonia' AND c.relkind = 'r' AND c.relname = ANY($1::text[])`,
      [tabelas],
    );
    const presentes = new Set(existentes.rows.map((row) => String(row.nome)));
    const sql = financeTeamDependencyCountSql([...presentes]);
    for (const equipe of equipes.rows) {
      if (presentes.size !== tabelas.length) {
        linhas.push(`equipe_financeiro=mantida id=${equipe.id} motivo=tabela_ausente`);
        continue;
      }
      const contagem = await banco.query(sql, [equipe.id]);
      const registro = contagem.rows[0] ?? {};
      const totais = Object.fromEntries(tabelas.map((tabela) => [tabela, numero(registro[tabela])]));
      const plano = planFinanceTeamRemoval(totais);
      if (plano.action === "keep") {
        linhas.push(`equipe_financeiro=mantida id=${equipe.id} dependencias=${plano.blocking.map((item) => `${item.table}:${item.total}`).join(",")}`);
        continue;
      }
      await banco.query("SAVEPOINT ajuste_equipe");
      try {
        const removida = await banco.query(
          `DELETE FROM colonia.teams AS t
           USING colonia.editions AS e
           WHERE t.id = $1
             AND e.id = t.edition_id
             AND e.year = 2027
             AND lower(btrim(t.name)) = 'financeiro'
             AND NOT EXISTS (SELECT 1 FROM colonia.edition_assignments WHERE team_id = t.id)
             AND NOT EXISTS (SELECT 1 FROM colonia.staff_attendance WHERE team_id = t.id)
             AND NOT EXISTS (SELECT 1 FROM colonia.activities WHERE team_id = t.id)
             AND NOT EXISTS (SELECT 1 FROM colonia.tasks WHERE target_team_id = t.id)
             AND NOT EXISTS (SELECT 1 FROM colonia.edition_permission_teams WHERE team_id = t.id)
             AND NOT EXISTS (SELECT 1 FROM colonia.participations WHERE team_id = t.id)`,
          [equipe.id],
        );
        await banco.query("RELEASE SAVEPOINT ajuste_equipe");
        linhas.push(`equipe_financeiro=${(removida.rowCount ?? 0) > 0 ? "removida" : "mantida"} id=${equipe.id}`);
      } catch {
        await banco.query("ROLLBACK TO SAVEPOINT ajuste_equipe");
        linhas.push(`equipe_financeiro=mantida id=${equipe.id} motivo=erro_de_banco`);
      }
    }
    await banco.query("COMMIT");
    return linhas;
  } catch (error) {
    await banco.query("ROLLBACK");
    throw error;
  }
}
