import { useState } from "react";
import {
  effectiveReach, grantCovers, grantError, grantFor, permissionCatalog, permissionDefinition,
  type AccessLink, type PermissionGrant, type PermissionId, type ScopeKind,
} from "@colonia/shared";

type Opcao = { id: string; name: string };

type Propriedades = {
  valor: PermissionGrant[];
  aoMudar: (valor: PermissionGrant[]) => void;
  teto: readonly PermissionGrant[];
  vinculoAtor: AccessLink;
  vinculoAlvo: AccessLink;
  turmas: readonly Opcao[];
  equipes: readonly Opcao[];
  bloqueadas?: readonly PermissionGrant[];
  somenteLeitura?: boolean;
};

const rotuloEscopo: Record<ScopeKind, string> = {
  own: "Próprias turmas e equipes",
  classrooms: "Turmas específicas",
  teams: "Equipes específicas",
  all: "Todas as turmas ou equipes da edição",
};

export function MatrizPermissoes({
  valor, aoMudar, teto, vinculoAtor, vinculoAlvo, turmas, equipes, bloqueadas = [], somenteLeitura = false,
}: Propriedades) {
  const [recolhidos, setRecolhidos] = useState<Record<string, boolean>>({});
  const turmasIds = turmas.map((item) => item.id);
  const equipesIds = equipes.map((item) => item.id);
  const grupos = new Map<string, Array<(typeof permissionCatalog)[number]>>();
  for (const item of permissionCatalog) {
    const lista = grupos.get(item.moduleLabel) ?? [];
    lista.push(item);
    grupos.set(item.moduleLabel, lista);
  }

  function concedida(id: PermissionId) {
    return valor.find((item) => item.permission === id) ?? null;
  }

  function bloqueada(id: PermissionId) {
    return bloqueadas.find((item) => item.permission === id) ?? null;
  }

  function podeConceder(id: PermissionId) {
    return Boolean(grantFor(teto, id));
  }

  function idsCobertos(id: PermissionId, tipo: "classrooms" | "teams") {
    const tetoGrant = grantFor(teto, id);
    if (!tetoGrant) return [];
    const alcance = effectiveReach(tetoGrant, vinculoAtor);
    if (tipo === "classrooms") {
      return alcance.classrooms === "all" ? turmasIds : turmasIds.filter((item) => alcance.classrooms.includes(item));
    }
    return alcance.teams === "all" ? equipesIds : equipesIds.filter((item) => alcance.teams.includes(item));
  }

  function cabe(concessao: PermissionGrant) {
    const tetoGrant = grantFor(teto, concessao.permission);
    if (!tetoGrant || grantError(concessao, vinculoAlvo, turmasIds, equipesIds)) return false;
    return grantCovers(tetoGrant, concessao, vinculoAtor, vinculoAlvo);
  }

  function padrao(id: PermissionId): PermissionGrant {
    const definicao = permissionDefinition(id);
    const todas: PermissionGrant = { permission: id, scope: "all", classroomIds: [], teamIds: [] };
    if (definicao.reach === "none") return todas;
    const propria: PermissionGrant = { permission: id, scope: "own", classroomIds: [], teamIds: [] };
    const tetoGrant = grantFor(teto, id);
    const candidatas = [propria, ...(tetoGrant ? [tetoGrant] : []), todas];
    return candidatas.find(cabe) ?? propria;
  }

  function definir(proxima: PermissionGrant[]) {
    aoMudar(proxima);
  }

  function alternar(id: PermissionId, marcado: boolean) {
    if (marcado) definir([...valor.filter((item) => item.permission !== id), padrao(id)]);
    else definir(valor.filter((item) => item.permission !== id));
  }

  function alterar(id: PermissionId, parcial: Partial<PermissionGrant>) {
    definir(valor.map((item) => item.permission === id ? { ...item, ...parcial } : item));
  }

  function escoposDe(id: PermissionId) {
    const definicao = permissionDefinition(id);
    const alcance = definicao.reach as "none" | "classroom" | "team" | "both";
    if (alcance === "none") return [];
    const opcoes: ScopeKind[] = [];
    if (cabe({ permission: id, scope: "own", classroomIds: [], teamIds: [] })) opcoes.push("own");
    if (alcance !== "team" && idsCobertos(id, "classrooms").length) opcoes.push("classrooms");
    if (alcance !== "classroom" && idsCobertos(id, "teams").length) opcoes.push("teams");
    if (cabe({ permission: id, scope: "all", classroomIds: [], teamIds: [] })) opcoes.push("all");
    return opcoes;
  }

  function escolherEscopo(id: PermissionId, scope: ScopeKind) {
    if (scope === "classrooms") {
      const cobertos = idsCobertos(id, "classrooms");
      const propria = vinculoAlvo.classroomIds?.find((id) => cobertos.includes(id)) ?? vinculoAlvo.classroomId;
      const inicial = propria && cobertos.includes(propria) ? [propria] : cobertos.slice(0, 1);
      alterar(id, { scope, classroomIds: inicial, teamIds: [] });
      return;
    }
    if (scope === "teams") {
      const cobertos = idsCobertos(id, "teams");
      const propria = vinculoAlvo.teamIds?.find((item) => cobertos.includes(item)) ?? vinculoAlvo.teamId;
      const inicial = propria && cobertos.includes(propria) ? [propria] : cobertos.slice(0, 1);
      alterar(id, { scope, classroomIds: [], teamIds: inicial });
      return;
    }
    alterar(id, { scope, classroomIds: [], teamIds: [] });
  }

  return (
    <div className="grid min-w-0 gap-3">
      {[...grupos.entries()].map(([modulo, itens]) => {
        const visiveis = itens.filter((item) => podeConceder(item.id) || bloqueada(item.id));
        if (!visiveis.length) return null;
        const editaveis = visiveis.filter((item) => podeConceder(item.id) && !bloqueada(item.id));
        const marcadas = editaveis.filter((item) => concedida(item.id));
        const recolhido = Boolean(recolhidos[modulo]);
        function selecionarTodas() {
          const atuais = new Set(valor.map((item) => item.permission));
          definir([...valor, ...editaveis.filter((item) => !atuais.has(item.id)).map((item) => padrao(item.id))]);
        }
        function limpar() {
          definir(valor.filter((item) => !editaveis.some((acao) => acao.id === item.permission)));
        }
        return (
          <section key={modulo} className="min-w-0 rounded-2xl border border-[#e2e9f1] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#243b56]">{modulo}</h3>
              <span className="rounded-full bg-[#eaf3fc] px-2.5 py-1 text-[11px] font-semibold text-brand">
                {marcadas.length + visiveis.filter((item) => bloqueada(item.id)).length} concedida(s)
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="inline-flex min-h-11 items-center rounded-full border border-[#d7e3ef] bg-white px-3 text-xs font-semibold text-[#526780]"
                aria-expanded={!recolhido}
                onClick={() => setRecolhidos((atual) => ({ ...atual, [modulo]: !recolhido }))}
              >
                {recolhido ? "Expandir" : "Recolher"}
              </button>
              {!somenteLeitura && editaveis.length > 0 ? (
                <>
                  <button type="button" className="inline-flex min-h-11 items-center rounded-full border border-[#d7e3ef] bg-white px-3 text-xs font-semibold text-[#243b56]" onClick={selecionarTodas}>
                    Selecionar todas
                  </button>
                  <button type="button" className="inline-flex min-h-11 items-center rounded-full border border-[#d7e3ef] bg-white px-3 text-xs font-semibold text-[#243b56]" onClick={limpar}>
                    Limpar seleção
                  </button>
                </>
              ) : null}
            </div>
            {recolhido ? null : <ul className="mt-3 grid gap-3">
              {visiveis.map((item) => {
                const fixa = bloqueada(item.id);
                const concessao = concedida(item.id);
                const marcada = Boolean(concessao || fixa);
                const escopos = concessao ? escoposDe(item.id) : [];
                return (
                  <li key={item.id} className="grid min-w-0 gap-2 rounded-xl bg-[#f8fbfe] p-3">
                    <label className="flex min-h-11 items-center gap-3 text-sm text-[#243b56]">
                      <input
                        type="checkbox"
                        className="size-5 shrink-0 accent-[#1f6feb]"
                        checked={marcada}
                        disabled={somenteLeitura || Boolean(fixa) || !podeConceder(item.id)}
                        onChange={(evento) => alternar(item.id, evento.target.checked)}
                      />
                      <span>
                        {item.label}
                        {marcada ? <span className="ml-2 rounded-full bg-[#e7f6ee] px-2 py-0.5 text-[11px] font-semibold text-[#1f7a4d]">Concedida</span> : null}
                        {fixa ? <span className="mt-1 block text-xs text-[#6d8298]">Concedida por outra administração</span> : null}
                      </span>
                    </label>
                    {concessao && (permissionDefinition(item.id).reach as string) === "none" ? (
                      <p className="pl-6 text-xs text-[#6d8298]">Vale para a edição inteira.</p>
                    ) : null}
                    {concessao && escopos.length > 0 ? (
                      <div className="grid gap-2 pl-6">
                        <label className="grid min-w-0 gap-1 text-xs font-semibold text-[#526780]">
                          Abrangência
                          <select
                            className="h-11 w-full min-w-0 max-w-full rounded-xl border border-[#d7e3ef] bg-white px-2 text-sm text-[#243b56]"
                            value={concessao.scope}
                            disabled={somenteLeitura}
                            onChange={(evento) => escolherEscopo(item.id, evento.target.value as ScopeKind)}
                          >
                            {escopos.map((escopo) => <option key={escopo} value={escopo}>{rotuloEscopo[escopo]}</option>)}
                          </select>
                        </label>
                        {concessao.scope === "classrooms" ? (
                          <ListaIds
                            opcoes={turmas.filter((turma) => idsCobertos(item.id, "classrooms").includes(turma.id))}
                            selecionados={concessao.classroomIds}
                            somenteLeitura={somenteLeitura}
                            aoMudar={(ids) => alterar(item.id, { classroomIds: ids })}
                          />
                        ) : null}
                        {concessao.scope === "teams" ? (
                          <ListaIds
                            opcoes={equipes.filter((equipe) => idsCobertos(item.id, "teams").includes(equipe.id))}
                            selecionados={concessao.teamIds}
                            somenteLeitura={somenteLeitura}
                            aoMudar={(ids) => alterar(item.id, { teamIds: ids })}
                          />
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>}
          </section>
        );
      })}
    </div>
  );
}

function ListaIds({ opcoes, selecionados, somenteLeitura, aoMudar }: {
  opcoes: readonly Opcao[];
  selecionados: readonly string[];
  somenteLeitura: boolean;
  aoMudar: (ids: string[]) => void;
}) {
  return (
    <ul className="grid gap-1 sm:grid-cols-2">
      {opcoes.map((opcao) => (
        <li key={opcao.id}>
          <label className="flex min-h-11 items-center gap-3 text-sm text-[#243b56]">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-[#1f6feb]"
              checked={selecionados.includes(opcao.id)}
              disabled={somenteLeitura}
              onChange={(evento) => {
                const proximo = evento.target.checked
                  ? [...selecionados, opcao.id]
                  : selecionados.filter((id) => id !== opcao.id);
                if (proximo.length) aoMudar(proximo);
              }}
            />
            {opcao.name}
          </label>
        </li>
      ))}
    </ul>
  );
}
