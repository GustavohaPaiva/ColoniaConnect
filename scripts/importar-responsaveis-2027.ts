/**
 * Carga pontual dos responsáveis de música, teatro e orações de 2027.
 * O CSV é parcial: só grava as linhas do arquivo.
 * Não cria rota. Não altera o cronograma.
 * Só grava no projeto DEV já reconhecido pela ferramenta de contas.
 *
 * Prévia:  npx tsx --env-file-if-exists=.env scripts/importar-responsaveis-2027.ts
 * Gravação: npx tsx --env-file-if-exists=.env scripts/importar-responsaveis-2027.ts --gravar
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  interpretarLinhaResponsavel,
  isoDate,
  presentationAssignmentSchema,
  samePresentationAssignment,
  utcDate,
  type PresentationKind,
  type PrayerMoment,
} from "@colonia/shared";
import { assertDevAccountTarget } from "../apps/api/src/account-support.js";
import { connectDatabase } from "../apps/api/src/db.js";

const gravar = process.argv.includes("--gravar");
const csvPath = join(dirname(fileURLToPath(import.meta.url)), "..", "apps", "responsaveis_colonia_2027_parcial.csv");
const colunas = "data;tipo;momento_oracao;turma;responsavel_livre;observacao";

type LinhaCsv = {
  data: string;
  tipo: string;
  momentoOracao: string;
  turma: string;
  responsavelLivre: string;
  observacao: string;
};

type Pronta = {
  date: string;
  kind: PresentationKind;
  prayerMoment: PrayerMoment | null;
  ageGroup: string | null;
  classroomId: string | null;
  classroomName: string | null;
  freeResponsible: string | null;
  observacao: string;
};

function falhaSegura(error: unknown): string {
  if (!error || typeof error !== "object") return "Falha desconhecida.";
  const code = "code" in error && typeof error.code === "string" ? error.code : "";
  return code ? `Falha de banco (${code}).` : "Falha de banco.";
}

function lerCsv(texto: string): string[][] {
  const linhas: string[][] = [];
  let linha: string[] = [];
  let campo = "";
  let aspas = false;
  const fonte = texto.replace(/^\uFEFF/, "");
  for (let i = 0; i < fonte.length; i += 1) {
    const caractere = fonte[i];
    if (aspas) {
      if (caractere === '"') {
        if (fonte[i + 1] === '"') {
          campo += '"';
          i += 1;
        } else aspas = false;
      } else campo += caractere;
    } else if (caractere === '"') aspas = true;
    else if (caractere === ";") {
      linha.push(campo);
      campo = "";
    } else if (caractere === "\n") {
      linha.push(campo);
      linhas.push(linha);
      linha = [];
      campo = "";
    } else if (caractere !== "\r") campo += caractere;
  }
  if (campo.length > 0 || linha.length > 0) {
    linha.push(campo);
    linhas.push(linha);
  }
  return linhas.filter((item) => item.some((valor) => valor.trim()));
}

function carregarCsv(): LinhaCsv[] {
  const tabela = lerCsv(readFileSync(csvPath, "utf8"));
  const cabecalho = tabela[0]?.map((item) => item.trim());
  if (!cabecalho || cabecalho.join(";") !== colunas) throw new Error("O CSV não tem as colunas esperadas.");
  return tabela.slice(1).map((colunasLinha, indice) => {
    if (colunasLinha.length !== 6) throw new Error(`A linha ${indice + 2} do CSV não tem seis colunas.`);
    return {
      data: colunasLinha[0]?.trim() ?? "",
      tipo: colunasLinha[1]?.trim() ?? "",
      momentoOracao: colunasLinha[2]?.trim() ?? "",
      turma: colunasLinha[3]?.trim() ?? "",
      responsavelLivre: colunasLinha[4]?.trim() ?? "",
      observacao: colunasLinha[5]?.trim() ?? "",
    };
  });
}

function chave(item: { date: string; kind: string; prayerMoment: string | null; classroomId: string | null; freeResponsible: string | null }) {
  return [item.date, item.kind, item.prayerMoment ?? "", item.classroomId ?? "", (item.freeResponsible ?? "").toLocaleLowerCase("pt-BR")].join("|");
}

async function main() {
  assertDevAccountTarget(process.env.DATABASE_URL);
  const linhas = carregarCsv();
  if (linhas.length !== 5) throw new Error(`O CSV tem ${linhas.length} linhas; a carga parcial esperava 5.`);

  const db = connectDatabase();
  try {
    const edicoes = await db.edition.findMany({
      where: { year: 2027 },
      include: { operatingDays: { select: { date: true }, orderBy: { date: "asc" } } },
      orderBy: { name: "asc" },
    });
    const candidatas = edicoes.filter((edicao) => /col[oô]nia/i.test(edicao.name));
    const edicao = candidatas.length === 1 ? candidatas[0] : edicoes.length === 1 ? edicoes[0] : null;
    if (!edicao) {
      throw new Error(edicoes.length === 0
        ? "Nenhuma edição de 2027 foi encontrada no DEV."
        : `Há ${edicoes.length} edições de 2027 no DEV e nenhuma identificação única de Colônia.`);
    }
    const dias = edicao.operatingDays.map((dia) => isoDate(dia.date));
    if (dias.length === 0) throw new Error("A edição de 2027 não tem dias oficiais cadastrados.");
    const turmas = await db.classroom.findMany({
      where: { editionId: edicao.id },
      select: { id: true, name: true, ageGroup: true },
      orderBy: { minAge: "asc" },
    });
    const erros: string[] = [];
    const prontas: Pronta[] = [];
    linhas.forEach((linha, indice) => {
      const numero = indice + 2;
      const interpretada = interpretarLinhaResponsavel(linha);
      if (!interpretada.ok) {
        erros.push(`Linha ${numero}: ${interpretada.message}`);
        return;
      }
      if (!dias.includes(interpretada.value.date)) {
        erros.push(`Linha ${numero}: ${interpretada.value.date} não é um dia oficial da edição.`);
        return;
      }
      const daFaixa = interpretada.value.ageGroup
        ? turmas.filter((turma) => turma.ageGroup === interpretada.value.ageGroup)
        : [];
      if (interpretada.value.ageGroup && daFaixa.length !== 1) {
        erros.push(`Linha ${numero}: a faixa ${interpretada.value.ageGroup} encontrou ${daFaixa.length} turmas na edição.`);
        return;
      }
      const analisada = presentationAssignmentSchema.safeParse({
        date: interpretada.value.date,
        kind: interpretada.value.kind,
        prayerMoment: interpretada.value.prayerMoment,
        classroomId: daFaixa[0]?.id ?? null,
        freeResponsible: interpretada.value.freeResponsible,
      });
      if (!analisada.success) {
        erros.push(`Linha ${numero}: ${analisada.error.issues[0]?.message ?? "atribuição inválida."}`);
        return;
      }
      prontas.push({
        ...analisada.data,
        ageGroup: interpretada.value.ageGroup,
        classroomName: daFaixa[0]?.name ?? null,
        observacao: linha.observacao,
      });
    });

    const repetidasNoCsv = new Map<string, number>();
    for (const item of prontas) repetidasNoCsv.set(chave(item), (repetidasNoCsv.get(chave(item)) ?? 0) + 1);
    for (const [id, quantidade] of repetidasNoCsv) {
      if (quantidade > 1) erros.push(`O CSV repete a atribuição ${id} (${quantidade} vezes).`);
    }

    const atuais = await db.presentationAssignment.findMany({
      where: { editionId: edicao.id },
      select: { id: true, date: true, kind: true, prayerMoment: true, classroomId: true, freeResponsible: true },
    });
    const novas: Pronta[] = [];
    const ignoradas: string[] = [];
    for (const item of prontas) {
      const igual = atuais.some((atual) => samePresentationAssignment({
        date: isoDate(atual.date),
        kind: atual.kind,
        prayerMoment: atual.prayerMoment,
        classroomId: atual.classroomId,
        freeResponsible: atual.freeResponsible,
      }, item));
      if (igual) ignoradas.push(`${item.date} ${item.kind} ${item.prayerMoment ?? ""} ${item.classroomName ?? item.freeResponsible}: já existia igual.`);
      else novas.push(item);
    }

    const oracoes = [
      ...atuais.filter((item) => item.kind === "PRAYER").map((item) => ({ data: isoDate(item.date), momento: item.prayerMoment, origem: "banco" })),
      ...novas.filter((item) => item.kind === "PRAYER").map((item) => ({ data: item.date, momento: item.prayerMoment, origem: "csv" })),
    ];
    const porMomento = new Map<string, number>();
    for (const item of oracoes) {
      const id = `${item.data}|${item.momento ?? ""}`;
      porMomento.set(id, (porMomento.get(id) ?? 0) + 1);
    }
    const convivencias = [...porMomento.entries()].filter(([, quantidade]) => quantidade > 1).map(([id, quantidade]) => ({ momento: id, quantidade }));

    const previa = prontas.map((item) => ({
      data: item.date,
      tipo: item.kind,
      momento: item.prayerMoment,
      turma: item.classroomName,
      faixa: item.ageGroup,
      responsavelLivre: item.freeResponsible,
      observacao: item.observacao,
      acao: novas.includes(item) ? "inserir" : "ignorar",
    }));
    console.log(JSON.stringify({
      destino: "colonia-connect-dev",
      edicao: { id: edicao.id, nome: edicao.name, ano: edicao.year, situacao: edicao.status },
      diasOficiais: dias,
      turmas: turmas.map((turma) => ({ id: turma.id, nome: turma.name, faixa: turma.ageGroup })),
      csv: linhas.length,
      validas: prontas.length,
      inserir: novas.length,
      ignorar: ignoradas.length,
      erros,
      ignoradas,
      convivenciasNoMesmoMomento: convivencias,
      previa,
    }, null, 2));
    if (erros.length) throw new Error("A carga não gravou porque há linhas inválidas.");
    if (!gravar) {
      console.log("Prévia apenas. Nenhum responsável foi gravado.");
      return;
    }
    if (edicao.status === "CLOSED") throw new Error("A edição de 2027 está encerrada. A gravação fica bloqueada.");

    const antes = await db.presentationAssignment.count({ where: { editionId: edicao.id } });
    const coordenacoes = await db.editionAssignment.findMany({
      where: { editionId: edicao.id, role: "COORDINATION", active: true, volunteer: { user: { is: { active: true } } } },
      select: { volunteer: { select: { user: { select: { id: true, username: true, mustChangePassword: true } } } } },
    });
    const contas = coordenacoes.flatMap((item) => item.volunteer.user ? [item.volunteer.user] : [])
      .sort((esquerda, direita) => Number(esquerda.mustChangePassword) - Number(direita.mustChangePassword) || esquerda.username.localeCompare(direita.username));
    const autor = contas[0];
    if (!autor) throw new Error("A edição de 2027 não tem coordenação geral ativa para atribuir a autoria.");

    const inseridas = await db.$transaction(async (tx) => {
      const agora = await tx.presentationAssignment.findMany({
        where: { editionId: edicao.id },
        select: { date: true, kind: true, prayerMoment: true, classroomId: true, freeResponsible: true },
      });
      const pendentes = novas.filter((item) => !agora.some((atual) => samePresentationAssignment({
        date: isoDate(atual.date),
        kind: atual.kind,
        prayerMoment: atual.prayerMoment,
        classroomId: atual.classroomId,
        freeResponsible: atual.freeResponsible,
      }, item)));
      for (const item of pendentes) {
        await tx.presentationAssignment.create({
          data: {
            editionId: edicao.id,
            date: utcDate(item.date),
            kind: item.kind,
            prayerMoment: item.prayerMoment,
            classroomId: item.classroomId,
            freeResponsible: item.freeResponsible,
            createdById: autor.id,
          },
        });
      }
      return pendentes.length;
    });

    const depois = await db.presentationAssignment.count({ where: { editionId: edicao.id } });
    const persistidas = await db.presentationAssignment.findMany({
      where: { editionId: edicao.id },
      include: { classroom: { select: { name: true, ageGroup: true } } },
      orderBy: [{ date: "asc" }, { kind: "asc" }],
    });
    const conferidas = prontas.every((item) => persistidas.filter((atual) => samePresentationAssignment({
      date: isoDate(atual.date),
      kind: atual.kind,
      prayerMoment: atual.prayerMoment,
      classroomId: atual.classroomId,
      freeResponsible: atual.freeResponsible,
    }, item)).length === 1);
    if (!conferidas || depois !== antes + inseridas) {
      console.log(JSON.stringify({ conferidas: false, antes, depois, inseridas }, null, 2));
      throw new Error("A conferência depois da gravação encontrou diferença.");
    }
    console.log(JSON.stringify({
      conferidas: true,
      antes,
      depois,
      inseridas,
      ignoradas: ignoradas.length,
      registros: persistidas.map((item) => ({
        data: isoDate(item.date),
        tipo: item.kind,
        momento: item.prayerMoment,
        turma: item.classroom?.name ?? null,
        faixa: item.classroom?.ageGroup ?? null,
        responsavelLivre: item.freeResponsible,
      })),
    }, null, 2));
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  const texto = error instanceof Error && !/postgres|password|supabase/i.test(error.message) ? error.message : falhaSegura(error);
  console.error(texto);
  process.exitCode = 1;
});
