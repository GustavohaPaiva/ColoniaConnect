import { hasGrant, isOperationalDate, operationalEditionDays, type PermissionGrant } from "@colonia/shared";
import { formatarDataBrasileira } from "../../lib/datas";
import type { ChamadaTurma, PessoaEquipe } from "./chamada.types";

export type ResumoChamadas = {
  encerradas: number;
  pendentes: number;
  inconsistentes: number;
  presentes: number;
  ausentes: number;
  semMarcacao: number;
};

export type ResumoEquipe = {
  presentes: number;
  ausentes: number;
  semMarcacao: number;
};

export type SituacaoChamada = "encerrada" | "inconsistente" | "pronta" | "pendente" | "vazia";

export function podeAcompanharCriancas(concessoes: readonly PermissionGrant[]) {
  return hasGrant(concessoes, "attendance:read");
}

export function podeAcompanharEquipe(concessoes: readonly PermissionGrant[]) {
  return hasGrant(concessoes, "staff:read");
}

export function podeRegistrarVisitantes(concessoes: readonly PermissionGrant[]) {
  return hasGrant(concessoes, "visitors:write");
}

export function podeMarcarChamada(concessoes: readonly PermissionGrant[], somenteLeitura: boolean, diasOficiais: readonly string[], dia: string) {
  return !somenteLeitura && diaPermiteRegistro(diasOficiais, dia) && hasGrant(concessoes, "attendance:write");
}

export function podeEncerrarChamada(concessoes: readonly PermissionGrant[], somenteLeitura: boolean, diasOficiais: readonly string[], dia: string) {
  return !somenteLeitura && diaPermiteRegistro(diasOficiais, dia) && hasGrant(concessoes, "attendance:close");
}

export function podeReabrirChamada(concessoes: readonly PermissionGrant[], somenteLeitura: boolean, diasOficiais: readonly string[], dia: string) {
  return !somenteLeitura && diaPermiteRegistro(diasOficiais, dia) && hasGrant(concessoes, "attendance:reopen");
}

export function podeMarcarEquipe(concessoes: readonly PermissionGrant[], somenteLeitura: boolean, diasOficiais: readonly string[], dia: string) {
  return !somenteLeitura && diaPermiteRegistro(diasOficiais, dia) && hasGrant(concessoes, "staff:write");
}

export function semTurmaVinculada(papel: string, turmaId: string | null) {
  return papel === "CLASS_COORDINATOR" && !turmaId;
}

export function diaPermiteRegistro(diasOficiais: readonly string[], dia: string) {
  return isOperationalDate(dia) && diasOficiais.includes(dia);
}

export function diasOperacionaisDaChamada(diasOficiais: readonly string[]) {
  return operationalEditionDays(diasOficiais);
}

export function chamadaConcluida(chamada: Pick<ChamadaTurma, "closed" | "complete" | "concluded">) {
  return chamada.concluded && chamada.closed && chamada.complete;
}

export function chamadaInconsistente(chamada: Pick<ChamadaTurma, "closed" | "complete" | "inconsistent">) {
  return chamada.inconsistent || (chamada.closed && !chamada.complete);
}

export function turmaComCriancas(chamada: Pick<ChamadaTurma, "present" | "absent" | "unmarked">) {
  return chamada.present + chamada.absent + chamada.unmarked > 0;
}

export function situacaoChamada(chamada: Pick<ChamadaTurma, "closed" | "complete" | "concluded" | "inconsistent" | "present" | "absent" | "unmarked">): SituacaoChamada {
  if (!turmaComCriancas(chamada)) return "vazia";
  if (chamadaInconsistente(chamada)) return "inconsistente";
  if (chamadaConcluida(chamada)) return "encerrada";
  if (!chamada.closed && chamada.complete) return "pronta";
  return "pendente";
}

export const rotuloSituacao: Record<SituacaoChamada, string> = {
  encerrada: "Encerrada",
  inconsistente: "Encerrada com pendência",
  pronta: "Pronta para encerrar",
  pendente: "Pendente",
  vazia: "Sem crianças confirmadas",
};

export function resumirChamadas(chamadas: ChamadaTurma[]): ResumoChamadas {
  return chamadas.reduce<ResumoChamadas>((total, chamada) => {
    const comCriancas = turmaComCriancas(chamada);
    const concluida = comCriancas && chamadaConcluida(chamada);
    return {
      encerradas: total.encerradas + (concluida ? 1 : 0),
      pendentes: total.pendentes + (comCriancas && !concluida ? 1 : 0),
      inconsistentes: total.inconsistentes + (chamadaInconsistente(chamada) ? 1 : 0),
      presentes: total.presentes + chamada.present,
      ausentes: total.ausentes + chamada.absent,
      semMarcacao: total.semMarcacao + chamada.unmarked,
    };
  }, { encerradas: 0, pendentes: 0, inconsistentes: 0, presentes: 0, ausentes: 0, semMarcacao: 0 });
}

export function resumirEquipe(pessoas: Array<Pick<PessoaEquipe, "status" | "volunteerId">>): ResumoEquipe {
  const porPessoa = new Map<string, Pick<PessoaEquipe, "status">>();
  for (const pessoa of pessoas) porPessoa.set(pessoa.volunteerId, pessoa);
  const unicas = [...porPessoa.values()];
  return {
    presentes: unicas.filter((pessoa) => pessoa.status === "PRESENT").length,
    ausentes: unicas.filter((pessoa) => pessoa.status === "ABSENT").length,
    semMarcacao: unicas.filter((pessoa) => !pessoa.status).length,
  };
}

export function chaveDestino(pessoa: Pick<PessoaEquipe, "team" | "classroom">) {
  if (pessoa.team) return `team:${pessoa.team}`;
  if (pessoa.classroom) return `classroom:${pessoa.classroom}`;
  return "none";
}

export function opcoesDestinoEquipe(pessoas: PessoaEquipe[]) {
  const mapa = new Map<string, string>();
  for (const pessoa of pessoas) {
    const chave = chaveDestino(pessoa);
    if (!mapa.has(chave)) mapa.set(chave, pessoa.team ?? (pessoa.classroom ? `Turma ${pessoa.classroom}` : "Sem vínculo"));
  }
  return [...mapa.entries()].map(([valor, rotulo]) => ({ valor, rotulo }));
}

export function gruposEquipe(pessoas: PessoaEquipe[]) {
  const mapa = new Map<string, PessoaEquipe[]>();
  for (const pessoa of pessoas) {
    const nome = pessoa.team ?? (pessoa.classroom ? `Turma ${pessoa.classroom}` : "Sem vínculo");
    const lista = mapa.get(nome) ?? [];
    lista.push(pessoa);
    mapa.set(nome, lista);
  }
  return [...mapa.entries()].map(([nome, integrantes]) => ({ nome, pessoas: integrantes }));
}

export function textoChamada(papel: string) {
  if (papel === "COORDINATION") return "Veja o andamento de cada turma, registre as presenças e acompanhe equipes e visitantes.";
  if (papel === "CLASS_COORDINATOR") return "Registre a presença das crianças confirmadas da sua turma e acompanhe os voluntários vinculados.";
  return "Registre a presença dos voluntários da sua equipe.";
}

export function tituloEquipe(papel: string) {
  if (papel === "COORDINATION") return "Equipes";
  if (papel === "CLASS_COORDINATOR") return "Voluntários da turma";
  return "Sua equipe";
}

export function destaqueChamada(papel: string, resumo: ResumoChamadas | null, presentesEquipe: number | null, carregando: boolean, veCriancas = false) {
  if (carregando) return { numero: "…", legenda: "Carregando o dia" };
  if (!veCriancas) {
    const total = presentesEquipe ?? 0;
    return { numero: String(total), legenda: total === 1 ? "Voluntário presente" : "Voluntários presentes" };
  }
  const encerradas = resumo?.encerradas ?? 0;
  return { numero: String(encerradas), legenda: encerradas === 1 ? "Turma com chamada encerrada" : "Turmas com chamada encerrada" };
}

export function opcoesDiaChamada(diasOficiais: readonly string[], diaAtual: string) {
  const oficiais = diasOperacionaisDaChamada(diasOficiais);
  const opcoes = oficiais.map((dia) => ({ valor: dia, rotulo: formatarDataBrasileira(dia) }));
  if (diaAtual && !oficiais.includes(diaAtual)) {
    const rotulo = formatarDataBrasileira(diaAtual);
    opcoes.unshift({ valor: diaAtual, rotulo: rotulo ? `${rotulo} · consulta` : "Consulta" });
  }
  return opcoes;
}

export function rotuloEvento(acao: string) {
  if (acao === "closed") return "Encerramento";
  if (acao === "reopened") return "Reabertura";
  return "Registro";
}

export function vazioEquipe(papel: string) {
  if (papel === "CLASS_COORDINATOR") return "Nenhum voluntário vinculado à sua turma.";
  if (papel === "COORDINATION") return "Nenhum voluntário ativo nesta edição.";
  return "Nenhum voluntário vinculado à sua equipe.";
}
