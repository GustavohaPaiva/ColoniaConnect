import { requisitar } from "@/services/api";

export type OpcaoCadastro = { id: string; name: string };

export type NovoColaborador = {
  fullName: string;
  phone: string | undefined;
  role: string;
  teamId: string | null;
  classroomId: string | null;
  username: string | undefined;
};

export function listarVoluntarios(edicaoId: string) {
  return requisitar<Array<Record<string, unknown>>>(`/editions/${edicaoId}/volunteers`);
}

export function listarContas() {
  return requisitar<Array<Record<string, unknown>>>("/accounts");
}

export function listarTurmasEquipe(edicaoId: string) {
  return requisitar<OpcaoCadastro[]>(`/editions/${edicaoId}/classrooms`).catch(() => []);
}

export function listarEquipesColaborador(edicaoId: string) {
  return requisitar<OpcaoCadastro[]>(`/editions/${edicaoId}/teams`).catch(() => []);
}

export function cadastrarColaborador(edicaoId: string, corpo: NovoColaborador) {
  return requisitar<{ temporaryPassword: string | null }>(`/editions/${edicaoId}/volunteers`, { method: "POST", body: corpo });
}

export function redefinirSenha(contaId: unknown) {
  return requisitar<{ temporaryPassword: string }>(`/accounts/${contaId}/reset`, { method: "POST", body: {} });
}
