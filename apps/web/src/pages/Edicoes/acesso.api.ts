import type { PermissionGrant } from "@colonia/shared";
import { requisitar } from "@/services/api";

export type ParticipacaoAcesso = {
  id: string;
  active: boolean;
  participationFunction: "COORDINATOR" | "SUPPORT" | "MONITOR" | "VOLUNTEER";
  classroomId: string | null;
  classroomName: string | null;
  teamId: string | null;
  teamName: string | null;
};

export type PessoaAcesso = {
  volunteerId: string;
  fullName: string;
  phone: string | null;
  username: string | null;
  hasAccount: boolean;
  userActive: boolean;
  mustChangePassword: boolean;
  access: { active: boolean; kind: "OPERATIONAL" | "COORDINATION" } | null;
  participations: ParticipacaoAcesso[];
};

export type AtorAcesso = {
  coordination: boolean;
  grants: PermissionGrant[];
  classroomIds: string[];
  teamIds: string[];
  canResetPassword: boolean;
};

export type DestinoAcesso = { id: string; name: string; active: boolean };

export type ListaAcesso = {
  summary: { activeAccess: number; disabledAccess: number; withoutAccount: number; withoutEditionAccess: number };
  classrooms: DestinoAcesso[];
  teams: DestinoAcesso[];
  actor: AtorAcesso;
  people: PessoaAcesso[];
};

export type DetalheAcesso = PessoaAcesso & {
  grants: PermissionGrant[];
  classrooms: DestinoAcesso[];
  teams: DestinoAcesso[];
  actor: AtorAcesso;
};

export type AcessoCriado = {
  volunteerId: string;
  username: string;
  createdAccount: boolean;
  active: boolean;
  temporaryPassword?: string;
};

export function obterAcessos(edicaoId: string) {
  return requisitar<ListaAcesso>(`/editions/${edicaoId}/access`);
}

export function obterAcesso(edicaoId: string, volunteerId: string) {
  return requisitar<DetalheAcesso>(`/editions/${edicaoId}/access/${volunteerId}`);
}

export function criarAcesso(edicaoId: string, corpo: {
  volunteerId: string;
  username?: string;
  active: boolean;
  grants: PermissionGrant[];
}) {
  return requisitar<AcessoCriado>(`/editions/${edicaoId}/access`, { method: "POST", body: corpo });
}

export function alterarAtivacaoAcesso(edicaoId: string, volunteerId: string, active: boolean) {
  return requisitar<{ volunteerId: string; active: boolean }>(`/editions/${edicaoId}/access/${volunteerId}/activation`, {
    method: "POST",
    body: { active },
  });
}

export function salvarPermissoesAcesso(edicaoId: string, volunteerId: string, grants: PermissionGrant[]) {
  return requisitar<{ grants: PermissionGrant[] }>(`/editions/${edicaoId}/access/${volunteerId}/permissions`, {
    method: "PUT",
    body: { grants },
  });
}

export function redefinirSenhaAcesso(edicaoId: string, volunteerId: string) {
  return requisitar<{ username: string; name: string; temporaryPassword: string; global: boolean }>(
    `/editions/${edicaoId}/access/${volunteerId}/password`,
    { method: "POST", body: {} },
  );
}

export type CopiaPermissaoOmitida = { permission: string; label: string; reason: string };

export function preverCopiaPermissoes(edicaoId: string, corpo: { sourceVolunteerId: string; targetVolunteerId: string }) {
  return requisitar<{ grants: PermissionGrant[]; omitted: CopiaPermissaoOmitida[] }>(
    `/editions/${edicaoId}/access/copy-preview`,
    { method: "POST", body: corpo },
  );
}
