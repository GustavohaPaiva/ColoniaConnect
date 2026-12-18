import { Search, SlidersHorizontal, X } from "lucide-react";
import { roleLabels, type ViewerEdition } from "@colonia/shared";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/Campo";
import { Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { rotulosHistorico, rotulosOrdenacao, rotulosSituacao } from "../voluntarios.rotulos";
import type { EquipeVoluntario, FiltrosVoluntarios } from "../voluntarios.types";

type Propriedades = {
  edicao: ViewerEdition;
  edicoes: ViewerEdition[];
  aoEscolherEdicao?: (id: string) => void;
  busca: string;
  aoBuscar: (valor: string) => void;
  filtros: FiltrosVoluntarios;
  aoFiltrar: <K extends keyof FiltrosVoluntarios>(chave: K, valor: FiltrosVoluntarios[K]) => void;
  equipes: EquipeVoluntario[];
  aoLimpar: () => void;
  filtrosAtivos: boolean;
};

export function FiltrosVoluntarios({ edicao, edicoes, aoEscolherEdicao, busca, aoBuscar, filtros, aoFiltrar, equipes, aoLimpar, filtrosAtivos }: Propriedades) {
  const extras = [filtros.role, filtros.teamId, filtros.history].filter(Boolean).length;
  const funcoes = [{ valor: "", rotulo: "Todas as funções" }, ...Object.entries(roleLabels).map(([valor, rotulo]) => ({ valor, rotulo }))];
  return (
    <section className="grid gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-4 shadow-[0_2px_4px_#223b5b05] sm:p-5">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(12rem,0.8fr)_minmax(12rem,0.8fr)]">
        <Campo rotulo="Buscar por nome">
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Entrada value={busca} onChange={(evento) => aoBuscar(evento.target.value)} placeholder="Nome do voluntário" className="pl-9" aria-label="Buscar voluntário pelo nome" />
          </div>
        </Campo>
        <Campo rotulo="Edição de participação">
          <Seletor
            valor={edicao.id}
            aoMudar={(valor) => aoEscolherEdicao?.(valor)}
            desabilitado={!aoEscolherEdicao || edicoes.length < 2}
            opcoes={(edicoes.length ? edicoes : [edicao]).map((item) => ({ valor: item.id, rotulo: `${item.name} ${item.year}` }))}
            rotuloAcessivel="Edição de referência"
          />
        </Campo>
        <Campo rotulo="Situação na edição">
          <Seletor valor={filtros.status} aoMudar={(valor) => aoFiltrar("status", valor as FiltrosVoluntarios["status"])} opcoes={[{ valor: "", rotulo: "Todas as situações" }, ...Object.entries(rotulosSituacao).map(([valor, rotulo]) => ({ valor, rotulo }))]} />
        </Campo>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Campo rotulo="Ordenação" className="min-w-[14rem] flex-1">
          <Seletor valor={filtros.sort} aoMudar={(valor) => aoFiltrar("sort", valor as FiltrosVoluntarios["sort"])} opcoes={Object.entries(rotulosOrdenacao).map(([valor, rotulo]) => ({ valor, rotulo }))} />
        </Campo>
        {filtrosAtivos ? <Button type="button" variant="ghost" onClick={aoLimpar}><X aria-hidden />Limpar filtros</Button> : null}
      </div>
      <details className="group rounded-2xl border border-border bg-[#f8fbfe]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-[#344b65]">
          <span className="inline-flex items-center gap-2"><SlidersHorizontal aria-hidden className="size-4 text-brand" />Função, equipe e histórico</span>
          {extras > 0 ? <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-brand-dark">{extras} ativos</span> : <span className="text-xs font-medium text-muted-foreground group-open:hidden">Abrir</span>}
        </summary>
        <div className="grid gap-3 border-t border-border px-4 py-4 md:grid-cols-2 xl:grid-cols-3">
          <Campo rotulo="Função na edição">
            <Seletor valor={filtros.role} aoMudar={(valor) => aoFiltrar("role", valor)} opcoes={funcoes} />
          </Campo>
          <Campo rotulo="Equipe da edição">
            <Seletor valor={filtros.teamId} aoMudar={(valor) => aoFiltrar("teamId", valor)} opcoes={[{ valor: "", rotulo: "Todas as equipes" }, ...equipes.map((equipe) => ({ valor: equipe.id, rotulo: equipe.active === false ? `${equipe.name} (inativa)` : equipe.name }))]} />
          </Campo>
          <Campo rotulo="Histórico" descricao="Já participou considera qualquer vínculo em outra edição, inclusive encerrado.">
            <Seletor valor={filtros.history} aoMudar={(valor) => aoFiltrar("history", valor as FiltrosVoluntarios["history"])} opcoes={[{ valor: "", rotulo: "Todo o histórico" }, ...Object.entries(rotulosHistorico).map(([valor, rotulo]) => ({ valor, rotulo }))]} />
          </Campo>
        </div>
      </details>
      <FiltrosAtivos busca={busca} filtros={filtros} equipes={equipes} aoBuscar={aoBuscar} aoFiltrar={aoFiltrar} />
    </section>
  );
}

function FiltrosAtivos({ busca, filtros, equipes, aoBuscar, aoFiltrar }: Pick<Propriedades, "busca" | "filtros" | "equipes" | "aoBuscar" | "aoFiltrar">) {
  const chips: Array<{ id: string; rotulo: string; aoRemover: () => void }> = [];
  if (busca.trim()) chips.push({ id: "q", rotulo: `Nome: ${busca.trim()}`, aoRemover: () => aoBuscar("") });
  if (filtros.status) chips.push({ id: "status", rotulo: rotulosSituacao[filtros.status], aoRemover: () => aoFiltrar("status", "") });
  if (filtros.role) chips.push({ id: "funcao", rotulo: roleLabels[filtros.role] ?? filtros.role, aoRemover: () => aoFiltrar("role", "") });
  if (filtros.teamId) chips.push({ id: "equipe", rotulo: equipes.find((equipe) => equipe.id === filtros.teamId)?.name ?? "Equipe", aoRemover: () => aoFiltrar("teamId", "") });
  if (filtros.history) chips.push({ id: "historico", rotulo: rotulosHistorico[filtros.history], aoRemover: () => aoFiltrar("history", "") });
  if (filtros.sort !== "name_asc") chips.push({ id: "ordem", rotulo: rotulosOrdenacao[filtros.sort], aoRemover: () => aoFiltrar("sort", "name_asc") });
  if (!chips.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Filtros ativos">
      {chips.map((chip) => (
        <li key={chip.id}>
          <button type="button" className="inline-flex items-center gap-1 rounded-full border border-[#c5daf0] bg-secondary px-3 py-1 text-xs font-semibold text-brand-dark" onClick={chip.aoRemover}>
            {chip.rotulo}
            <X aria-hidden className="size-3" />
            <span className="sr-only">Remover filtro</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
