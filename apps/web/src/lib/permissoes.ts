import { hasGrant, modulesForGrants, type PermissionId, type ViewerEdition } from "@colonia/shared";
import type { IdModulo } from "@/types/pagina";

export function permite(edicao: Pick<ViewerEdition, "permissions">, permissao: PermissionId) {
  return hasGrant(edicao.permissions, permissao);
}

export function modulosDaEdicao(edicao: Pick<ViewerEdition, "permissions">): IdModulo[] {
  return [...modulesForGrants(edicao.permissions)];
}
