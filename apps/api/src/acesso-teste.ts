import { legacyGrants } from "@colonia/shared";

type Consulta = { where?: Record<string, unknown> };

function chave(where: Record<string, unknown> | undefined) {
  const composta = where?.editionId_volunteerId;
  if (!composta || typeof composta !== "object") return {};
  return composta as { editionId?: string; volunteerId?: string };
}

/** Acesso oficial para testes de unidade que antes autorizavam pelo vínculo antigo. */
export function acessoDeTeste(role: string, editionId: string, edition: object, volunteerId = "volunteer") {
  const kind = role === "COORDINATION" ? "COORDINATION" : "OPERATIONAL";
  const linha = { editionId, volunteerId, kind, active: true, edition };
  const daPessoa = (where?: Record<string, unknown>) => !where?.volunteerId || where.volunteerId === volunteerId;
  return {
    editionAccess: {
      findUnique: async ({ where }: Consulta = {}) => {
        const alvo = chave(where);
        if (alvo.editionId && alvo.editionId !== editionId) return null;
        if (alvo.volunteerId && alvo.volunteerId !== volunteerId) return null;
        return linha;
      },
      findFirst: async ({ where }: Consulta = {}) => {
        if (role !== "COORDINATION" || !daPessoa(where)) return null;
        if (where?.kind && where.kind !== "COORDINATION") return null;
        return linha;
      },
      findMany: async ({ where }: Consulta = {}) => {
        if (!daPessoa(where)) return [];
        if (where?.editionId && where.editionId !== editionId) return [];
        if (where?.kind === "COORDINATION" && role !== "COORDINATION") return [];
        return [linha];
      },
    },
    editionPermission: {
      findMany: async () => (role === "COORDINATION" ? [] : legacyGrants(role).map((grant) => ({
        permission: grant.permission,
        scopeKind: grant.scope === "own" ? "OWN" : grant.scope === "classrooms" ? "CLASSROOMS" : grant.scope === "teams" ? "TEAMS" : "ALL",
        classrooms: grant.classroomIds.map((classroomId) => ({ classroomId })),
        teams: grant.teamIds.map((teamId) => ({ teamId })),
      }))),
    },
    participation: {
      findMany: async () => (role === "CLASS_COORDINATOR" ? [{ classroomId: "room", teamId: null }] : []),
    },
    edition: {
      findUnique: async ({ where }: Consulta = {}) => (!where?.id || where.id === editionId ? edition : null),
    },
  };
}
