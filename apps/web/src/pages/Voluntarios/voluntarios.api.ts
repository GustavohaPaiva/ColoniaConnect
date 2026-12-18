import type { VolunteerDetail, VolunteerMatch, VolunteerRegistryPage } from "@colonia/shared";
import { requisitar } from "@/services/api";
import type { EquipeVoluntario, FiltrosVoluntarios, FormularioVoluntario } from "./voluntarios.types";

export function listarCadastro(consulta: { editionId: string; q?: string; cursor?: string } & FiltrosVoluntarios) {
  const parametros = new URLSearchParams();
  parametros.set("editionId", consulta.editionId);
  if (consulta.q) parametros.set("q", consulta.q);
  if (consulta.role) parametros.set("role", consulta.role);
  if (consulta.teamId) parametros.set("teamId", consulta.teamId);
  if (consulta.status) parametros.set("status", consulta.status);
  if (consulta.history) parametros.set("history", consulta.history);
  if (consulta.sort) parametros.set("sort", consulta.sort);
  parametros.set("limit", "25");
  if (consulta.cursor) parametros.set("cursor", consulta.cursor);
  return requisitar<VolunteerRegistryPage>(`/volunteers?${parametros.toString()}`);
}

export function listarEquipes(edicaoId: string) {
  return requisitar<EquipeVoluntario[]>(`/editions/${edicaoId}/teams?status=all`);
}

export function conferirDuplicidade(corpo: { fullName: string; phone?: string | null }) {
  return requisitar<{ matches: VolunteerMatch[] }>("/volunteers/preview", { method: "POST", body: corpo });
}

export function cadastrarVoluntario(formulario: FormularioVoluntario) {
  const emergencia = [formulario.emergencyName, formulario.emergencyRelationship, formulario.emergencyPhone].some((valor) => valor.trim());
  return requisitar<{ volunteerId: string }>("/volunteers", {
    method: "POST",
    body: {
      fullName: formulario.fullName,
      birthDate: formulario.birthDate || null,
      phone: formulario.phone || null,
      address: {
        street: formulario.street,
        neighborhood: formulario.neighborhood,
        number: formulario.number,
      },
      emergency: emergencia ? {
        fullName: formulario.emergencyName,
        relationship: formulario.emergencyRelationship,
        phone: formulario.emergencyPhone,
      } : null,
    },
  });
}

export function listarContas() {
  return requisitar<Array<{ id: string; name: string; username: string }>>("/accounts");
}

export function redefinirSenha(contaId: string) {
  return requisitar<{ temporaryPassword: string }>(`/accounts/${contaId}/reset`, { method: "POST", body: {} });
}

export function obterVoluntario(voluntarioId: string) {
  return requisitar<VolunteerDetail>(`/volunteers/${voluntarioId}`);
}
