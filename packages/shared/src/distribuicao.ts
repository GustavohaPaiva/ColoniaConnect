import { z } from "zod";
import { normalizeName } from "./domain.js";
import { isFinanceTeamName, participationFunctions, type ParticipationFunction } from "./participation.js";

const funcaoSchema = z.enum(participationFunctions);

export const distributionDestinationSchema = z.object({
  kind: z.enum(["classroom", "team"]),
  id: z.uuid(),
}).strict();

export const replacementSchema = z.object({
  participationId: z.uuid(),
  participationFunction: funcaoSchema.nullable(),
}).strict().superRefine((valor, ctx) => {
  if (valor.participationFunction === "COORDINATOR") {
    ctx.addIssue({
      code: "custom",
      message: "A coordenação substituída precisa receber outra função ou ser removida.",
      path: ["participationFunction"],
    });
  }
});

export const distributionInputSchema = z.object({
  volunteerIds: z.array(z.uuid()).min(1, "Selecione ao menos um voluntário.").max(80, "Selecione no máximo 80 voluntários."),
  destination: distributionDestinationSchema,
  participationFunction: funcaoSchema,
  replacement: replacementSchema.nullish(),
}).strict().superRefine((valor, ctx) => {
  if (valor.participationFunction === "COORDINATOR" && valor.volunteerIds.length > 1) {
    ctx.addIssue({
      code: "custom",
      message: "A função Coordenador aceita uma pessoa por destino. Distribua as demais em outra função.",
      path: ["volunteerIds"],
    });
  }
  if (new Set(valor.volunteerIds).size !== valor.volunteerIds.length) {
    ctx.addIssue({
      code: "custom",
      message: "Cada pessoa pode ser selecionada uma vez.",
      path: ["volunteerIds"],
    });
  }
});

export const participationChangeSchema = z.object({
  participationFunction: funcaoSchema,
  destination: distributionDestinationSchema,
  replacement: replacementSchema.nullish(),
}).strict();

export const participationActivationSchema = z.object({
  active: z.boolean("Informe se a participação fica ativa."),
  replacement: replacementSchema.nullish(),
}).strict();

export const rosterMemberInputSchema = z.object({
  volunteerId: z.uuid(),
  participationFunction: funcaoSchema,
}).strict();

export const rosterSaveSchema = z.object({
  members: z.array(rosterMemberInputSchema).max(80, "Selecione no máximo 80 voluntários."),
  replacement: replacementSchema.nullish(),
  expectedRevision: z.string().trim().min(1, "Informe a revisão atual da distribuição.").max(8000),
}).strict().superRefine((valor, ctx) => {
  if (new Set(valor.members.map((item) => item.volunteerId)).size !== valor.members.length) {
    ctx.addIssue({
      code: "custom",
      message: "Cada pessoa pode ser selecionada uma vez.",
      path: ["members"],
    });
  }
  if (valor.members.filter((item) => item.participationFunction === "COORDINATOR").length > 1) {
    ctx.addIssue({
      code: "custom",
      message: "A função Coordenador aceita uma pessoa por destino.",
      path: ["members"],
    });
  }
});

export type DistributionInput = z.infer<typeof distributionInputSchema>;
export type ParticipationChangeInput = z.infer<typeof participationChangeSchema>;
export type ParticipationActivationInput = z.infer<typeof participationActivationSchema>;
export type ReplacementInput = z.infer<typeof replacementSchema>;
export type RosterSaveInput = z.infer<typeof rosterSaveSchema>;
export type RosterMemberInput = z.infer<typeof rosterMemberInputSchema>;

export type DestinationKind = "classroom" | "team";

export type DestinationState = {
  kind: DestinationKind;
  id: string;
  name: string;
  active: boolean;
  finance: boolean;
};

export type ParticipationRecord = {
  id: string;
  editionId: string;
  volunteerId: string;
  volunteerName: string;
  participationFunction: ParticipationFunction;
  classroomId: string | null;
  teamId: string | null;
  active: boolean;
};

export type VolunteerIdentity = {
  id: string;
  fullName: string;
};

export type EscritaDistribuicao =
  | { kind: "create"; volunteerId: string; participationFunction: ParticipationFunction; classroomId: string | null; teamId: string | null }
  | { kind: "reactivate"; participationId: string; participationFunction: ParticipationFunction }
  | { kind: "replace-function"; participationId: string; participationFunction: ParticipationFunction }
  | { kind: "deactivate"; participationId: string }
  | { kind: "move"; participationId: string; participationFunction: ParticipationFunction; classroomId: string | null; teamId: string | null };

export type PlanoDistribuicao =
  | { ok: true; writes: EscritaDistribuicao[] }
  | { ok: false; status: 400 | 404 | 409; message: string };

export type DistributionDestinationView = {
  kind: DestinationKind;
  id: string;
  name: string;
  active: boolean;
};

export type DistributionParticipation = {
  id: string;
  participationFunction: ParticipationFunction;
  active: boolean;
  destination: DistributionDestinationView;
};

export type DistributionPerson = {
  volunteerId: string;
  fullName: string;
  participations: DistributionParticipation[];
};

export type DistributionSummary = {
  registered: number;
  distributed: number;
  undistributed: number;
  withoutCoordinator: number;
};

export type DistributionSnapshot = {
  summary: DistributionSummary;
  people: DistributionPerson[];
  classrooms: Array<{ id: string; name: string; active: boolean }>;
  teams: Array<{ id: string; name: string; active: boolean; finance: boolean }>;
};

export type RosterMember = {
  volunteerId: string;
  fullName: string;
  participationFunction: ParticipationFunction;
};

export type DestinationRoster = {
  kind: DestinationKind;
  id: string;
  coordinator: RosterMember | null;
  roster: RosterMember[];
};

type Substituicao = { participationId: string; participationFunction: ParticipationFunction | null };

export function idsDoDestino(destination: { kind: DestinationKind; id: string }) {
  return destination.kind === "classroom"
    ? { classroomId: destination.id, teamId: null }
    : { classroomId: null, teamId: destination.id };
}

export function apontaPara(row: { classroomId: string | null; teamId: string | null }, destination: { kind: DestinationKind; id: string }) {
  return destination.kind === "classroom" ? row.classroomId === destination.id : row.teamId === destination.id;
}

function juntar(partes: string[]) {
  if (partes.length <= 1) return partes[0] ?? "";
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

function fraseDestino(kind: DestinationKind, name: string) {
  return kind === "classroom" ? `da turma ${name}` : `da equipe ${name}`;
}

function daEdicao(rows: readonly ParticipationRecord[], editionId: string) {
  return rows.filter((row) => row.editionId === editionId);
}

function coordenadorAtivo(rows: readonly ParticipationRecord[], destination: { kind: DestinationKind; id: string }) {
  return rows.find((row) => row.active && row.participationFunction === "COORDINATOR" && apontaPara(row, destination)) ?? null;
}

function linhaNoDestino(rows: readonly ParticipationRecord[], volunteerId: string, destination: { kind: DestinationKind; id: string }) {
  return rows.find((row) => row.volunteerId === volunteerId && apontaPara(row, destination)) ?? null;
}

function destinoDe(row: { classroomId: string | null; teamId: string | null }): { kind: DestinationKind; id: string } | null {
  if (row.classroomId) return { kind: "classroom", id: row.classroomId };
  if (row.teamId) return { kind: "team", id: row.teamId };
  return null;
}

function recusarDestino(destino: DestinationState, mesmo: boolean): PlanoDistribuicao | null {
  if (destino.finance || isFinanceTeamName(destino.name)) {
    return { ok: false, status: 409, message: "Financeiro é um módulo do sistema e não recebe participação de equipe." };
  }
  if (!destino.active && !mesmo) {
    return { ok: false, status: 409, message: "Este destino está inativo e não recebe novas participações." };
  }
  return null;
}

function mensagemDuplicata(linhas: ParticipationRecord[], funcao: ParticipationFunction, destino: DestinationState) {
  const lugar = fraseDestino(destino.kind, destino.name);
  const lista = juntar(linhas.map((linha) => linha.volunteerName));
  if (funcao === "COORDINATOR" && linhas.every((linha) => linha.participationFunction === "COORDINATOR")) {
    return linhas.length === 1 ? `${lista} já é o coordenador ${lugar}.` : `${lista} já são coordenadores ${lugar}.`;
  }
  const verbo = linhas.length === 1 ? "já participa" : "já participam";
  const ajuste = linhas.length === 1 ? "Altere a função na participação existente." : "Altere a função nas participações existentes.";
  return `${lista} ${verbo} ${lugar}. ${ajuste}`;
}

function resolverSubstituicao(
  rows: readonly ParticipationRecord[],
  destino: DestinationState,
  voluntarioId: string,
  replacement: Substituicao | undefined,
): PlanoDistribuicao {
  if (replacement?.participationFunction === "COORDINATOR") {
    return { ok: false, status: 409, message: "A coordenação substituída precisa receber outra função ou ser removida." };
  }
  const atual = coordenadorAtivo(rows, destino);
  if (!atual || atual.volunteerId === voluntarioId) {
    if (replacement) {
      return { ok: false, status: 409, message: "A substituição só se aplica quando já existe outro coordenador neste destino." };
    }
    return { ok: true, writes: [] };
  }
  if (!replacement) {
    return {
      ok: false,
      status: 409,
      message: `${atual.volunteerName} é o coordenador ${fraseDestino(destino.kind, destino.name)}. Confirme a substituição informando a nova função ou a remoção.`,
    };
  }
  if (replacement.participationId !== atual.id) {
    return { ok: false, status: 409, message: "A substituição precisa indicar a coordenação atual deste destino." };
  }
  if (replacement.participationFunction == null) {
    return { ok: true, writes: [{ kind: "deactivate", participationId: atual.id }] };
  }
  return {
    ok: true,
    writes: [{ kind: "replace-function", participationId: atual.id, participationFunction: replacement.participationFunction }],
  };
}

function substituicaoInformada(replacement: ReplacementInput | null | undefined): Substituicao | undefined {
  if (!replacement) return undefined;
  return { participationId: replacement.participationId, participationFunction: replacement.participationFunction };
}

export function planDistribution(input: {
  editionId: string;
  volunteerIds: readonly string[];
  destination: { kind: DestinationKind; id: string };
  participationFunction: ParticipationFunction;
  replacement?: ReplacementInput | null;
}, context: {
  destinations: readonly DestinationState[];
  participations: readonly ParticipationRecord[];
  volunteers: readonly VolunteerIdentity[];
}): PlanoDistribuicao {
  if (input.participationFunction === "COORDINATOR" && input.volunteerIds.length > 1) {
    return { ok: false, status: 409, message: "A função Coordenador aceita uma pessoa por destino. Distribua as demais em outra função." };
  }
  if (new Set(input.volunteerIds).size !== input.volunteerIds.length) {
    return { ok: false, status: 400, message: "Cada pessoa pode ser selecionada uma vez." };
  }
  const destino = context.destinations.find((item) => item.kind === input.destination.kind && item.id === input.destination.id);
  if (!destino) return { ok: false, status: 409, message: "O destino selecionado não pertence a esta edição." };
  const recusa = recusarDestino(destino, false);
  if (recusa) return recusa;

  const linhas = daEdicao(context.participations, input.editionId);
  const duplicadas: ParticipationRecord[] = [];
  const reativacoes: ParticipationRecord[] = [];
  const criacoes: string[] = [];
  for (const volunteerId of input.volunteerIds) {
    if (!context.volunteers.some((voluntario) => voluntario.id === volunteerId)) {
      return { ok: false, status: 400, message: "Selecione apenas voluntários cadastrados." };
    }
    const existente = linhaNoDestino(linhas, volunteerId, destino);
    if (!existente) criacoes.push(volunteerId);
    else if (existente.active) duplicadas.push(existente);
    else reativacoes.push(existente);
  }
  if (duplicadas.length) return { ok: false, status: 409, message: mensagemDuplicata(duplicadas, input.participationFunction, destino) };

  const writes: EscritaDistribuicao[] = [];
  if (input.participationFunction === "COORDINATOR") {
    const substituicao = resolverSubstituicao(linhas, destino, input.volunteerIds[0] ?? "", substituicaoInformada(input.replacement));
    if (!substituicao.ok) return substituicao;
    writes.push(...substituicao.writes);
  } else if (input.replacement) {
    return { ok: false, status: 409, message: "A substituição só se aplica quando a função é Coordenador." };
  }

  const colunas = idsDoDestino(destino);
  for (const linha of reativacoes) {
    writes.push({ kind: "reactivate", participationId: linha.id, participationFunction: input.participationFunction });
  }
  for (const volunteerId of criacoes) {
    writes.push({ kind: "create", volunteerId, participationFunction: input.participationFunction, ...colunas });
  }
  return { ok: true, writes };
}

export function planParticipationChange(input: {
  participationId: string;
  participationFunction: ParticipationFunction;
  destination: { kind: DestinationKind; id: string };
  replacement?: ReplacementInput | null;
}, context: {
  destinations: readonly DestinationState[];
  participations: readonly ParticipationRecord[];
}): PlanoDistribuicao {
  const atual = context.participations.find((row) => row.id === input.participationId);
  if (!atual) return { ok: false, status: 404, message: "Participação não encontrada nesta edição." };
  const destino = context.destinations.find((item) => item.kind === input.destination.kind && item.id === input.destination.id);
  if (!destino) return { ok: false, status: 409, message: "O destino selecionado não pertence a esta edição." };
  const linhas = daEdicao(context.participations, atual.editionId);
  const mesmo = apontaPara(atual, destino);
  if (!mesmo && !atual.active) {
    return { ok: false, status: 409, message: "Reative a participação antes de alterar o destino." };
  }
  const recusa = recusarDestino(destino, mesmo);
  if (recusa) return recusa;
  if (!mesmo) {
    const outra = linhaNoDestino(linhas, atual.volunteerId, destino);
    if (outra) {
      return { ok: false, status: 409, message: `${atual.volunteerName} já tem participação ${fraseDestino(destino.kind, destino.name)}. Reative a participação existente.` };
    }
  }
  if (mesmo && atual.participationFunction === input.participationFunction) {
    if (input.replacement) {
      return { ok: false, status: 409, message: "A substituição só se aplica quando esta participação passa a ser a coordenação." };
    }
    return { ok: true, writes: [] };
  }

  const writes: EscritaDistribuicao[] = [];
  if (input.participationFunction === "COORDINATOR" && atual.active) {
    const substituicao = resolverSubstituicao(linhas, destino, atual.volunteerId, substituicaoInformada(input.replacement));
    if (!substituicao.ok) return substituicao;
    writes.push(...substituicao.writes);
  } else if (input.replacement) {
    return { ok: false, status: 409, message: "A substituição só se aplica quando esta participação passa a ser a coordenação." };
  }

  if (mesmo) {
    writes.push({ kind: "replace-function", participationId: atual.id, participationFunction: input.participationFunction });
  } else {
    writes.push({ kind: "move", participationId: atual.id, participationFunction: input.participationFunction, ...idsDoDestino(destino) });
  }
  return { ok: true, writes };
}

export function planActivation(input: {
  participationId: string;
  active: boolean;
  replacement?: ReplacementInput | null;
}, context: {
  destinations: readonly DestinationState[];
  participations: readonly ParticipationRecord[];
}): PlanoDistribuicao {
  const atual = context.participations.find((row) => row.id === input.participationId);
  if (!atual) return { ok: false, status: 404, message: "Participação não encontrada nesta edição." };
  if (input.active === atual.active) {
    if (input.replacement) {
      return { ok: false, status: 409, message: "A substituição só se aplica ao definir um coordenador." };
    }
    return { ok: true, writes: [] };
  }
  if (!input.active) {
    if (input.replacement) {
      return { ok: false, status: 409, message: "A substituição só se aplica ao definir um coordenador." };
    }
    return { ok: true, writes: [{ kind: "deactivate", participationId: atual.id }] };
  }

  const apontado = destinoDe(atual);
  if (!apontado) return { ok: false, status: 409, message: "A participação precisa de uma turma ou de uma equipe." };
  const destino = context.destinations.find((item) => item.kind === apontado.kind && item.id === apontado.id);
  if (!destino) return { ok: false, status: 409, message: "O destino selecionado não pertence a esta edição." };
  const recusa = recusarDestino(destino, false);
  if (recusa) return recusa;

  const writes: EscritaDistribuicao[] = [];
  if (atual.participationFunction === "COORDINATOR") {
    const substituicao = resolverSubstituicao(daEdicao(context.participations, atual.editionId), destino, atual.volunteerId, substituicaoInformada(input.replacement));
    if (!substituicao.ok) return substituicao;
    writes.push(...substituicao.writes);
  } else if (input.replacement) {
    return { ok: false, status: 409, message: "A substituição só se aplica ao definir um coordenador." };
  }
  writes.push({ kind: "reactivate", participationId: atual.id, participationFunction: atual.participationFunction });
  return { ok: true, writes };
}

function compararNome(esquerda: { fullName: string; id: string }, direita: { fullName: string; id: string }) {
  return esquerda.fullName.localeCompare(direita.fullName, "pt-BR") || esquerda.id.localeCompare(direita.id);
}

/**
 * Lista ativa por destino, só desta edição.
 * Chamadas, cozinha, tarefas e relatórios passam a usar esta lista na etapa 5.
 */
export function rosterByDestination(editionId: string, rows: readonly ParticipationRecord[]): DestinationRoster[] {
  const grupos = new Map<string, DestinationRoster>();
  for (const row of rows) {
    if (row.editionId !== editionId || !row.active) continue;
    const destino = destinoDe(row);
    if (!destino) continue;
    const chave = `${destino.kind}:${destino.id}`;
    const grupo = grupos.get(chave) ?? { ...destino, coordinator: null, roster: [] };
    const membro = { volunteerId: row.volunteerId, fullName: row.volunteerName, participationFunction: row.participationFunction };
    grupo.roster.push(membro);
    if (row.participationFunction === "COORDINATOR") grupo.coordinator = membro;
    grupos.set(chave, grupo);
  }
  for (const grupo of grupos.values()) {
    grupo.roster.sort((esquerda, direita) => compararNome(
      { fullName: esquerda.fullName, id: esquerda.volunteerId },
      { fullName: direita.fullName, id: direita.volunteerId },
    ));
  }
  return [...grupos.values()];
}

export function buildDistributionSnapshot(input: {
  editionId: string;
  volunteers: readonly VolunteerIdentity[];
  participations: readonly ParticipationRecord[];
  classrooms: readonly { id: string; name: string; active: boolean }[];
  teams: readonly { id: string; name: string; active: boolean }[];
}): DistributionSnapshot {
  const voluntarios = [...new Map(input.volunteers.map((voluntario) => [voluntario.id, voluntario])).values()];
  const salas = new Map(input.classrooms.map((sala) => [sala.id, sala]));
  const equipes = new Map(input.teams.map((equipe) => [equipe.id, equipe]));
  const porPessoa = new Map<string, DistributionParticipation[]>();
  for (const row of input.participations) {
    if (row.editionId !== input.editionId) continue;
    const destino = destinoDe(row);
    if (!destino) continue;
    const origem = destino.kind === "classroom" ? salas.get(destino.id) : equipes.get(destino.id);
    if (!origem) continue;
    const lista = porPessoa.get(row.volunteerId) ?? [];
    lista.push({
      id: row.id,
      participationFunction: row.participationFunction,
      active: row.active,
      destination: { kind: destino.kind, id: destino.id, name: origem.name, active: origem.active },
    });
    porPessoa.set(row.volunteerId, lista);
  }

  const people = voluntarios.map((voluntario) => ({
    volunteerId: voluntario.id,
    fullName: voluntario.fullName,
    participations: (porPessoa.get(voluntario.id) ?? []).sort((esquerda, direita) => {
      if (esquerda.active !== direita.active) return esquerda.active ? -1 : 1;
      return esquerda.destination.name.localeCompare(direita.destination.name, "pt-BR") || esquerda.id.localeCompare(direita.id);
    }),
  })).sort((esquerda, direita) => compararNome(
    { fullName: esquerda.fullName, id: esquerda.volunteerId },
    { fullName: direita.fullName, id: direita.volunteerId },
  ));

  const distribuidos = new Set(people.filter((pessoa) => pessoa.participations.some((item) => item.active)).map((pessoa) => pessoa.volunteerId));
  const destinosAtivos = [
    ...input.classrooms.filter((sala) => sala.active).map((sala) => ({ kind: "classroom" as const, id: sala.id })),
    ...input.teams.filter((equipe) => equipe.active && !isFinanceTeamName(equipe.name)).map((equipe) => ({ kind: "team" as const, id: equipe.id })),
  ];
  const semCoordenador = destinosAtivos.filter((destino) => !input.participations.some((row) =>
    row.editionId === input.editionId && row.active && row.participationFunction === "COORDINATOR" && apontaPara(row, destino),
  )).length;

  return {
    summary: {
      registered: voluntarios.length,
      distributed: distribuidos.size,
      undistributed: voluntarios.length - distribuidos.size,
      withoutCoordinator: semCoordenador,
    },
    people,
    classrooms: [...input.classrooms].sort((esquerda, direita) => esquerda.name.localeCompare(direita.name, "pt-BR")),
    teams: [...input.teams]
      .map((equipe) => ({ ...equipe, finance: isFinanceTeamName(equipe.name) }))
      .sort((esquerda, direita) => esquerda.name.localeCompare(direita.name, "pt-BR")),
  };
}

export function nomeCombina(nome: string, consulta: string) {
  const texto = normalizeName(consulta);
  if (!texto) return true;
  return normalizeName(nome).includes(texto);
}

function impressaoRevisao(texto: string) {
  let hash = 2166136261;
  for (let indice = 0; indice < texto.length; indice += 1) {
    hash ^= texto.charCodeAt(indice);
    hash = Math.imul(hash, 16777619);
  }
  let segundo = 2166136261;
  for (let indice = texto.length - 1; indice >= 0; indice -= 1) {
    segundo ^= texto.charCodeAt(indice);
    segundo = Math.imul(segundo, 16777619);
  }
  return `r${(hash >>> 0).toString(16).padStart(8, "0")}${(segundo >>> 0).toString(16).padStart(8, "0")}`;
}

export function rosterRevision(
  rows: readonly ParticipationRecord[],
  destination: { kind: DestinationKind; id: string },
  editionId?: string,
) {
  const partes = rows
    .filter((row) => (editionId ? row.editionId === editionId : true) && apontaPara(row, destination))
    .map((row) => `${row.id}:${row.volunteerId}:${row.participationFunction}:${row.active ? "1" : "0"}`)
    .sort();
  return partes.length ? impressaoRevisao(partes.join("|")) : "vazio";
}

export function planRosterSave(input: {
  editionId: string;
  destination: { kind: DestinationKind; id: string };
  members: readonly RosterMemberInput[];
  replacement?: ReplacementInput | null;
  expectedRevision: string;
}, context: {
  destinations: readonly DestinationState[];
  participations: readonly ParticipationRecord[];
  volunteers: readonly VolunteerIdentity[];
}): PlanoDistribuicao {
  if (new Set(input.members.map((item) => item.volunteerId)).size !== input.members.length) {
    return { ok: false, status: 400, message: "Cada pessoa pode ser selecionada uma vez." };
  }
  const coordenadores = input.members.filter((item) => item.participationFunction === "COORDINATOR");
  if (coordenadores.length > 1) {
    return { ok: false, status: 409, message: "A função Coordenador aceita uma pessoa por destino." };
  }
  const destino = context.destinations.find((item) => item.kind === input.destination.kind && item.id === input.destination.id);
  if (!destino) return { ok: false, status: 409, message: "O destino selecionado não pertence a esta edição." };
  const recusa = recusarDestino(destino, false);
  if (recusa) return recusa;

  const linhas = daEdicao(context.participations, input.editionId);
  const revisao = rosterRevision(linhas, destino, input.editionId);
  if (revisao !== input.expectedRevision) {
    return {
      ok: false,
      status: 409,
      message: "A distribuição deste destino foi alterada por outra pessoa. Recarregue e tente de novo.",
    };
  }

  for (const membro of input.members) {
    if (!context.volunteers.some((voluntario) => voluntario.id === membro.volunteerId)) {
      return { ok: false, status: 400, message: "Selecione apenas voluntários cadastrados." };
    }
  }

  const atuais = linhas.filter((row) => row.active && apontaPara(row, destino));
  const proposto = new Map(input.members.map((item) => [item.volunteerId, item.participationFunction]));
  const atualPorPessoa = new Map(atuais.map((row) => [row.volunteerId, row]));
  const coordenadorAtual = coordenadorAtivo(linhas, destino);
  const coordenadorNovo = coordenadores[0] ?? null;
  const trocaCoordenador = Boolean(
    coordenadorNovo && coordenadorAtual && coordenadorAtual.volunteerId !== coordenadorNovo.volunteerId,
  );

  if (trocaCoordenador) {
    const substituicao = resolverSubstituicao(
      linhas,
      destino,
      coordenadorNovo!.volunteerId,
      substituicaoInformada(input.replacement),
    );
    if (!substituicao.ok) return substituicao;
    const funcaoAntiga = proposto.get(coordenadorAtual!.volunteerId) ?? null;
    const esperada = input.replacement?.participationFunction ?? null;
    if (funcaoAntiga !== esperada) {
      return {
        ok: false,
        status: 409,
        message: "A substituição precisa repetir a nova função ou a remoção de quem deixa a coordenação.",
      };
    }
  } else if (input.replacement) {
    return { ok: false, status: 409, message: "A substituição só se aplica quando já existe outro coordenador neste destino." };
  }

  const writes: EscritaDistribuicao[] = [];
  if (trocaCoordenador) {
    const substituicao = resolverSubstituicao(
      linhas,
      destino,
      coordenadorNovo!.volunteerId,
      substituicaoInformada(input.replacement),
    );
    if (!substituicao.ok) return substituicao;
    writes.push(...substituicao.writes);
  }

  const jaTratados = new Set(
    trocaCoordenador && input.replacement?.participationFunction == null
      ? [coordenadorAtual!.volunteerId]
      : [],
  );

  for (const atual of atuais) {
    if (jaTratados.has(atual.volunteerId)) continue;
    if (!proposto.has(atual.volunteerId)) {
      writes.push({ kind: "deactivate", participationId: atual.id });
    }
  }

  const colunas = idsDoDestino(destino);
  const demais = input.members.filter((item) => item.participationFunction !== "COORDINATOR");
  const ordenados = coordenadorNovo ? [...demais, coordenadorNovo] : demais;
  for (const membro of ordenados) {
    const ativa = atualPorPessoa.get(membro.volunteerId);
    if (ativa) {
      if (ativa.participationFunction !== membro.participationFunction) {
        if (trocaCoordenador && ativa.volunteerId === coordenadorAtual?.volunteerId) continue;
        writes.push({
          kind: "replace-function",
          participationId: ativa.id,
          participationFunction: membro.participationFunction,
        });
      }
      continue;
    }
    const existente = linhaNoDestino(linhas, membro.volunteerId, destino);
    if (existente && !existente.active) {
      writes.push({
        kind: "reactivate",
        participationId: existente.id,
        participationFunction: membro.participationFunction,
      });
      continue;
    }
    writes.push({
      kind: "create",
      volunteerId: membro.volunteerId,
      participationFunction: membro.participationFunction,
      ...colunas,
    });
  }

  return { ok: true, writes };
}
