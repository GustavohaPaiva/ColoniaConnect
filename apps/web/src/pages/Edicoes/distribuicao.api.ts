import type { DistributionInput, DistributionSnapshot, ParticipationActivationInput, ParticipationChangeInput } from "@colonia/shared";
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
