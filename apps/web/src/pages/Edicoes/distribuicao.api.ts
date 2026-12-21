import type { DistributionInput, DistributionSnapshot, ParticipationActivationInput, ParticipationChangeInput, ParticipationFunction, RosterSaveInput } from "@colonia/shared";
import { requisitar } from "@/services/api";

export function obterDistribuicao(edicaoId: string) {
  return requisitar<DistributionSnapshot>(`/editions/${edicaoId}/distribution`);
}

export function distribuirVoluntarios(edicaoId: string, corpo: DistributionInput) {
  return requisitar<{ participationIds: string[] }>(`/editions/${edicaoId}/distribution`, { method: "POST", body: corpo });
}

export function alterarParticipacao(edicaoId: string, participacaoId: string, corpo: ParticipationChangeInput) {
  return requisitar<{ id: string }>(`/editions/${edicaoId}/participations/${participacaoId}`, { method: "PATCH", body: corpo });
}

export function alterarSituacaoParticipacao(edicaoId: string, participacaoId: string, corpo: ParticipationActivationInput) {
  return requisitar<{ id: string; active: boolean }>(`/editions/${edicaoId}/participations/${participacaoId}/activation`, { method: "POST", body: corpo });
}

export type DestinoMembros = {
  kind: "classroom" | "team";
  id: string;
  name: string;
  coordinator: { volunteerId: string; fullName: string; participationId: string } | null;
  members: Array<{ volunteerId: string; fullName: string; participationFunction: ParticipationFunction; participationId: string }>;
  revision: string;
};

export function obterMembrosDestino(edicaoId: string, kind: "classroom" | "team", destinationId: string) {
  return requisitar<DestinoMembros>(`/editions/${edicaoId}/destinations/${kind}/${destinationId}/roster`);
}

export function salvarMembrosDestino(edicaoId: string, kind: "classroom" | "team", destinationId: string, corpo: RosterSaveInput) {
  return requisitar<{ participationIds: string[]; revision: string }>(`/editions/${edicaoId}/destinations/${kind}/${destinationId}/roster`, { method: "PUT", body: corpo });
}
