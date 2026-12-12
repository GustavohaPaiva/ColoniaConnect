/**
 * Carga pontual das atividades do cronograma de 2027.
 * Não cria rota nem tela. Não altera nem apaga atividades já gravadas.
 * Só grava no projeto DEV já reconhecido pela ferramenta de contas.
 *
 * Prévia:  npx tsx --env-file-if-exists=.env scripts/importar-cronograma-2027.ts
 * Gravação: npx tsx --env-file-if-exists=.env scripts/importar-cronograma-2027.ts --gravar
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { activitySchema, isoDate, scheduleDecision, timeSchema, utcDate, type ActivityView } from "@colonia/shared";
import { assertDevAccountTarget } from "../apps/api/src/account-support.js";
import { connectDatabase } from "../apps/api/src/db.js";

const gravar = process.argv.includes("--gravar");
const csvPath = join(dirname(fileURLToPath(import.meta.url)), "..", "apps", "cronograma_colonia_2027.csv");

type Linha = {
  data: string;
  dia: string;
  tema: string;
  inicio: string;
  fim: string;
  atividade: string;
};

type AtividadePronta = {
  data: string;
  dia: string;
  title: string;
  startTime: string;
  endTime: string | null;
  notes: string | null;
};

type AtividadeAtual = {
  id: string;
  title: string;
  date: Date;
  startTime: string;
  endTime: string | null;
  notes: string | null;
  origin: "GENERAL" | "LOCAL";
  wholeEdition: boolean;
  teamId: string | null;
  createdById: string;
  classrooms: Array<{ classroomId: string }>;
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

function carregarCsv(): Linha[] {
  const tabela = lerCsv(readFileSync(csvPath, "utf8"));
  const cabecalho = tabela[0]?.map((item) => item.trim());
  if (!cabecalho || cabecalho.join(";") !== "data;dia;tema;inicio;fim;atividade") {
    throw new Error("O CSV não tem as colunas data, dia, tema, inicio, fim e atividade.");
  }
  return tabela.slice(1).map((colunas, indice) => {
    if (colunas.length !== 6) throw new Error(`A linha ${indice + 2} do CSV não tem seis colunas.`);
    return {
      data: colunas[0]?.trim() ?? "",
      dia: colunas[1]?.trim() ?? "",
      tema: colunas[2]?.trim() ?? "",
      inicio: colunas[3]?.trim() ?? "",
      fim: colunas[4]?.trim() ?? "",
      atividade: colunas[5]?.trim() ?? "",
    };
  });
}

function validar(linha: Linha, numero: number): { atividade: AtividadePronta } | { erro: string } {
  const notes = linha.tema.trim();
  if (notes.length > 500) return { erro: `Linha ${numero}: o tema passa de 500 caracteres.` };
  if (!linha.fim) {
    if (linha.atividade.trim().length < 3) return { erro: `Linha ${numero}: informe o nome da atividade.` };
    if (linha.atividade.trim().length > 120) return { erro: `Linha ${numero}: o nome pode ter no máximo 120 caracteres.` };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(linha.data)) return { erro: `Linha ${numero}: informe uma data válida.` };
    if (!timeSchema.safeParse(linha.inicio).success) return { erro: `Linha ${numero}: informe o horário no formato HH:MM.` };
    return {
      atividade: {
        data: linha.data,
        dia: linha.dia,
        title: linha.atividade.trim(),
        startTime: linha.inicio,
        endTime: null,
        notes: notes || null,
      },
    };
  }
  const analisada = activitySchema.safeParse({
    title: linha.atividade,
    date: linha.data,
    startTime: linha.inicio,
    endTime: linha.fim,
    notes: notes || null,
    wholeEdition: true,
  });
  if (!analisada.success) {
    return { erro: `Linha ${numero}: ${analisada.error.issues[0]?.message ?? "atividade inválida."}` };
  }
  return {
    atividade: {
      data: analisada.data.date,
      dia: linha.dia,
      title: analisada.data.title,
      startTime: analisada.data.startTime,
      endTime: analisada.data.endTime,
      notes: analisada.data.notes?.trim() ? analisada.data.notes.trim() : null,
    },
  };
}

function chave(data: string, inicio: string, titulo: string) {
  return `${data}|${inicio}|${titulo}`;
}

function contagemPorDia(atividades: Array<{ data: string }>) {
  const mapa = new Map<string, number>();
  for (const atividade of atividades) mapa.set(atividade.data, (mapa.get(atividade.data) ?? 0) + 1);
  return [...mapa.entries()].sort(([esquerda], [direita]) => esquerda.localeCompare(direita));
}

function vista(atual: AtividadeAtual, data: string): ActivityView {
  return {
    id: atual.id,
    origin: atual.origin,
    date: data,
    startTime: atual.startTime,
    endTime: atual.endTime ?? atual.startTime,
    wholeEdition: atual.wholeEdition,
    teamId: atual.teamId,
    classroomIds: atual.classrooms.map((item) => item.classroomId),
    title: atual.title,
    createdById: atual.createdById,
  };
}

function ordenarComoPainel<T extends { id: string; startTime: string; endTime: string | null; title: string }>(itens: T[]) {
  return itens.slice().sort((esquerda, direita) =>
    esquerda.startTime.localeCompare(direita.startTime)
    || (esquerda.endTime ?? "99:99").localeCompare(direita.endTime ?? "99:99")
    || esquerda.title.localeCompare(direita.title, "pt-BR")
    || esquerda.id.localeCompare(direita.id));
}

async function main() {
  assertDevAccountTarget(process.env.DATABASE_URL);
  const linhas = carregarCsv();
  if (linhas.length !== 91) throw new Error(`O CSV tem ${linhas.length} atividades; a carga esperava 91.`);

  const prontas: AtividadePronta[] = [];
  const erros: string[] = [];
  linhas.forEach((linha, indice) => {
    const resultado = validar(linha, indice + 2);
    if ("erro" in resultado) erros.push(resultado.erro);
    else prontas.push(resultado.atividade);
  });
  const chavesCsv = new Map<string, number>();
  for (const atividade of prontas) {
    const id = chave(atividade.data, atividade.startTime, atividade.title);
    chavesCsv.set(id, (chavesCsv.get(id) ?? 0) + 1);
  }
  for (const [id, quantidade] of chavesCsv) {
    if (quantidade > 1) erros.push(`O CSV repete a atividade ${id} (${quantidade} vezes).`);
  }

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
    if (edicao.status === "CLOSED") throw new Error("A edição de 2027 está encerrada. A gravação do cronograma fica bloqueada.");

    const dias = edicao.operatingDays.map((dia) => isoDate(dia.date));
    if (dias.length === 0) throw new Error("A edição de 2027 não tem dias de funcionamento cadastrados.");
    const permitidos = new Set(dias);
    const fora = [...new Set(prontas.map((item) => item.data))].filter((data) => !permitidos.has(data));
    if (fora.length) throw new Error(`Estas datas do CSV não são dias da edição: ${fora.join(", ")}.`);

    const coordenacoes = await db.editionAssignment.findMany({
      where: { editionId: edicao.id, role: "COORDINATION", active: true, volunteer: { user: { is: { active: true } } } },
      select: { volunteer: { select: { user: { select: { id: true, username: true, mustChangePassword: true } } } } },
    });
    const contas = coordenacoes.flatMap((item) => item.volunteer.user ? [item.volunteer.user] : [])
      .sort((esquerda, direita) => Number(esquerda.mustChangePassword) - Number(direita.mustChangePassword) || esquerda.username.localeCompare(direita.username));
    const autor = contas[0];
    if (!autor) throw new Error("A edição de 2027 não tem coordenação geral ativa para atribuir a autoria.");

    const atuais = await db.activity.findMany({
      where: { editionId: edicao.id, date: { in: dias.map((data) => utcDate(data)) } },
      include: { classrooms: { select: { classroomId: true } } },
    });
    const porChave = new Map<string, AtividadeAtual[]>();
    for (const atual of atuais) {
      const id = chave(isoDate(atual.date), atual.startTime, atual.title);
      porChave.set(id, [...(porChave.get(id) ?? []), atual]);
    }

    const novas: AtividadePronta[] = [];
    const ignoradas: string[] = [];
    for (const atividade of prontas) {
      const existentes = porChave.get(chave(atividade.data, atividade.startTime, atividade.title)) ?? [];
      if (existentes.length === 0) {
        novas.push(atividade);
        continue;
      }
      if (existentes.length > 1) {
        ignoradas.push(`${atividade.data} ${atividade.startTime} ${atividade.title}: já há ${existentes.length} registros; nenhum foi alterado.`);
        continue;
      }
      const existente = existentes[0];
      if (!existente) continue;
      const mesmoFim = (existente.endTime ?? null) === atividade.endTime;
      const mesmaNota = (existente.notes ?? null) === atividade.notes;
      if (mesmoFim && mesmaNota) ignoradas.push(`${atividade.data} ${atividade.startTime} ${atividade.title}: já existia igual.`);
      else ignoradas.push(`${atividade.data} ${atividade.startTime} ${atividade.title}: já existia com término ou tema diferente e foi mantida.`);
    }

    const resumo = {
      destino: "colonia-connect-dev",
      edicao: { id: edicao.id, nome: edicao.name, ano: edicao.year, situacao: edicao.status },
      dias,
      autoria: autor.username,
      previa: contagemPorDia(prontas).map(([data, quantidade]) => {
        const tema = prontas.find((item) => item.data === data)?.notes ?? null;
        const dia = prontas.find((item) => item.data === data)?.dia ?? "";
        return { data, dia, tema, quantidade, semTermino: prontas.filter((item) => item.data === data && !item.endTime).length };
      }),
      csv: prontas.length,
      inserir: novas.length,
      ignorar: ignoradas.length,
      erros,
      ignoradas,
    };
    console.log(JSON.stringify(resumo, null, 2));
    if (erros.length) throw new Error("A carga não gravou porque o CSV tem linhas inválidas.");
    if (!gravar) {
      console.log("Prévia apenas. Nenhuma atividade foi gravada.");
      return;
    }

    const antes = await db.activity.count({ where: { editionId: edicao.id } });
    const resultado = await db.$transaction(async (tx) => {
      const agora = await tx.activity.findMany({
        where: { editionId: edicao.id, date: { in: dias.map((data) => utcDate(data)) } },
        include: { classrooms: { select: { classroomId: true } } },
      });
      const ocupadas = new Set(agora.map((item) => chave(isoDate(item.date), item.startTime, item.title)));
      const pendentes = novas.filter((item) => !ocupadas.has(chave(item.data, item.startTime, item.title)));
      if (pendentes.length) {
        await tx.activity.createMany({
          data: pendentes.map((item) => ({
            editionId: edicao.id,
            title: item.title,
            date: utcDate(item.data),
            startTime: item.startTime,
            endTime: item.endTime,
            origin: "GENERAL" as const,
            teamId: null,
            wholeEdition: true,
            notes: item.notes,
            createdById: autor.id,
          })),
        });
      }
      const depois = await tx.activity.findMany({
        where: { editionId: edicao.id, date: { in: dias.map((data) => utcDate(data)) } },
        include: { classrooms: { select: { classroomId: true } } },
      });
      const conflitos: Array<{ editionId: string; generalActivityId: string; localActivityId: string }> = [];
      for (const item of pendentes) {
        const criada = depois.find((atual) => chave(isoDate(atual.date), atual.startTime, atual.title) === chave(item.data, item.startTime, item.title));
        if (!criada) throw new Error(`A atividade ${item.data} ${item.startTime} ${item.title} não foi encontrada após a gravação.`);
        const existentesNoDia = depois.filter((atual) => isoDate(atual.date) === item.data && atual.id !== criada.id);
        const decisao = scheduleDecision(existentesNoDia.map((atual) => vista(atual, item.data)), vista(criada, item.data));
        if (decisao.type === "blocked") throw new Error(`A atividade ${item.title} ficou bloqueada pela programação já existente.`);
        for (const local of decisao.overshadowed) {
          conflitos.push({ editionId: edicao.id, generalActivityId: criada.id, localActivityId: local.id });
        }
      }
      if (conflitos.length) {
        const ja = await tx.scheduleConflict.findMany({
          where: { editionId: edicao.id, OR: conflitos.map((item) => ({ generalActivityId: item.generalActivityId, localActivityId: item.localActivityId })) },
          select: { generalActivityId: true, localActivityId: true },
        });
        const conhecidos = new Set(ja.map((item) => `${item.generalActivityId}|${item.localActivityId}`));
        const faltantes = conflitos.filter((item) => !conhecidos.has(`${item.generalActivityId}|${item.localActivityId}`));
        if (faltantes.length) await tx.scheduleConflict.createMany({ data: faltantes });
      }
      return { inseridas: pendentes.length, conflitos: conflitos.length };
    });

    const persistidas = await db.activity.findMany({
      where: { editionId: edicao.id, date: { in: dias.map((data) => utcDate(data)) } },
      select: { id: true, title: true, date: true, startTime: true, endTime: true, notes: true, origin: true, wholeEdition: true },
    });
    const depois = await db.activity.count({ where: { editionId: edicao.id } });
    const divergencias: string[] = [];
    for (const atividade of prontas) {
      const encontrada = persistidas.filter((item) => chave(isoDate(item.date), item.startTime, item.title) === chave(atividade.data, atividade.startTime, atividade.title));
      if (encontrada.length !== 1) {
        divergencias.push(`${atividade.data} ${atividade.startTime} ${atividade.title}: ${encontrada.length} registros após a carga.`);
        continue;
      }
      const item = encontrada[0];
      if (!item || item.origin !== "GENERAL" || !item.wholeEdition || (item.endTime ?? null) !== atividade.endTime || (item.notes ?? null) !== atividade.notes) {
        divergencias.push(`${atividade.data} ${atividade.startTime} ${atividade.title}: o registro persistido não corresponde ao CSV.`);
      }
    }
    const painel = contagemPorDia(prontas).map(([data]) => {
      const doDia = ordenarComoPainel(persistidas.filter((item) => isoDate(item.date) === data).map((item) => ({
        id: item.id,
        title: item.title,
        startTime: item.startTime,
        endTime: item.endTime,
        notes: item.notes,
      })));
      return {
        data,
        quantidade: doDia.length,
        atividades: doDia.map((item) => ({
          horario: item.endTime ? `${item.startTime}–${item.endTime}` : `${item.startTime} (Sem término)`,
          titulo: item.title,
          tema: item.notes,
        })),
      };
    });
    if (divergencias.length || depois !== antes + resultado.inseridas) {
      console.log(JSON.stringify({ conferidas: false, antes, depois, inseridas: resultado.inseridas, divergencias }, null, 2));
      throw new Error("A conferência depois da gravação encontrou diferença.");
    }
    console.log(JSON.stringify({
      conferidas: true,
      antes,
      depois,
      inseridas: resultado.inseridas,
      ignoradas: ignoradas.length,
      conflitosLocais: resultado.conflitos,
      erros: 0,
      painel,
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
