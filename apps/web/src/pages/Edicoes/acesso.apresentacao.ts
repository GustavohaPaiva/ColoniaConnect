import { normalizeName, participationFunctionLabels, type ParticipationFunction } from "@colonia/shared";
import type { PessoaAcesso } from "./acesso.api";

export type FiltroAcesso = "" | "ativo" | "desabilitado" | "sem-conta" | "sem-acesso";

export type FiltrosAcesso = {
  busca: string;
  acesso: FiltroAcesso;
  classroomId: string;
  teamId: string;
  funcao: "" | ParticipationFunction;
};

export const filtrosAcessoIniciais: FiltrosAcesso = {
  busca: "",
  acesso: "",
  classroomId: "",
  teamId: "",
  funcao: "",
};

export function sugerirUsuario(nome: string) {
  const partes = normalizeName(nome).split(" ").filter(Boolean);
  const base = partes.length > 1 ? `${partes[0]}.${partes[partes.length - 1]}` : partes[0] ?? "voluntario";
  const usuario = base.replace(/[^a-z0-9._-]/g, "");
  return (usuario.length >= 3 ? usuario : `${usuario}.acesso`).slice(0, 64);
}

export function situacaoAcesso(pessoa: Pick<PessoaAcesso, "hasAccount" | "access">) {
  if (!pessoa.hasAccount) return "sem-conta" as const;
  if (pessoa.access?.active) return "ativo" as const;
  if (pessoa.access) return "desabilitado" as const;
  return "sem-acesso" as const;
}

export function rotuloSituacaoAcesso(pessoa: Pick<PessoaAcesso, "hasAccount" | "access" | "userActive">) {
  const situacao = situacaoAcesso(pessoa);
  if (situacao === "sem-conta") return "Sem conta";
  if (situacao === "sem-acesso") return "Sem acesso nesta edição";
  if (situacao === "desabilitado") return "Acesso desabilitado";
  return pessoa.userActive ? "Acesso ativo" : "Acesso ativo, conta desativada";
}

export function textoParticipacoes(pessoa: Pick<PessoaAcesso, "participations">) {
  const ativas = pessoa.participations.filter((item) => item.active);
  if (ativas.length === 0) return "Sem participação";
  return ativas.map((item) => {
    const destino = item.classroomName ?? item.teamName ?? "Destino";
    return `${destino} · ${participationFunctionLabels[item.participationFunction]}`;
  }).join(", ");
}

function participa(pessoa: PessoaAcesso, filtros: FiltrosAcesso) {
  const ativas = pessoa.participations.filter((item) => item.active);
  if (filtros.classroomId && !ativas.some((item) => item.classroomId === filtros.classroomId)) return false;
  if (filtros.teamId && !ativas.some((item) => item.teamId === filtros.teamId)) return false;
  if (filtros.funcao && !ativas.some((item) => item.participationFunction === filtros.funcao)) return false;
  return true;
}

export function filtrarAcessos(pessoas: readonly PessoaAcesso[], filtros: FiltrosAcesso) {
  const busca = normalizeName(filtros.busca);
  return pessoas.filter((pessoa) => {
    if (busca) {
      const nome = normalizeName(pessoa.fullName);
      const login = normalizeName(pessoa.username ?? "");
      if (!nome.includes(busca) && !login.includes(busca)) return false;
    }
    if (filtros.acesso && situacaoAcesso(pessoa) !== filtros.acesso) return false;
    return participa(pessoa, filtros);
  });
}

export function textoCredenciais(username: string, senha: string) {
  return `Usuário: ${username}\nSenha temporária: ${senha}\nA troca de senha é obrigatória no primeiro acesso.`;
}
