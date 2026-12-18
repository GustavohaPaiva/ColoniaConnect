import { participationFunctionLabels, roleLabels, type ParticipationFunction } from "@colonia/shared";

export const gradeCartoes = "grid items-stretch gap-3 md:grid-cols-2 xl:grid-cols-3";
export const gradeFormulario = "grid gap-4 sm:grid-cols-2";
export const gradeEndereco = "grid gap-4 sm:grid-cols-[minmax(0,1.4fr)_7rem_minmax(0,1fr)]";

export function mascaraTelefone(valor: string) {
  const digitos = valor.replace(/\D/g, "").slice(0, 11);
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 6) return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
  if (digitos.length <= 10) return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
}

export function formatarTelefone(valor: string | null | undefined) {
  if (!valor) return "";
  const digitos = valor.replace(/\D/g, "");
  if (digitos.length < 10 || digitos.length > 11) return valor;
  return mascaraTelefone(digitos);
}

export function situacaoDe(participacao: { active: boolean } | null): "ACTIVE" | "INACTIVE" | "NONE" {
  if (!participacao) return "NONE";
  return participacao.active ? "ACTIVE" : "INACTIVE";
}

export function linhaParticipacao(participacao: { role: string; teamName: string | null; classroomName: string | null; several?: boolean } | null) {
  if (!participacao) return "Sem atribuição nesta edição";
  if (participacao.several) return "Várias participações nesta edição";
  const funcao = roleLabels[participacao.role] ?? participationFunctionLabels[participacao.role as ParticipationFunction] ?? participacao.role;
  const lugar = [participacao.teamName, participacao.classroomName].filter(Boolean).join(" · ");
  return lugar ? `${funcao} · ${lugar}` : funcao;
}
