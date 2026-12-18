import { Search, SlidersHorizontal, X } from "lucide-react";
import type { ViewerEdition } from "@colonia/shared";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/Campo";
import { Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { faixasDasTurmas, rotulosHistorico, rotulosOrdenacao, rotulosSituacao } from "../criancas.rotulos";
import type { FiltrosCriancas, TurmaCrianca } from "../criancas.types";

type Propriedades = {
  edicao: ViewerEdition;
  edicoes: ViewerEdition[];
  aoEscolherEdicao?: (id: string) => void;
  coordenacao: boolean;
  busca: string;
  aoBuscar: (valor: string) => void;
  filtros: FiltrosCriancas;
  aoFiltrar: <K extends keyof FiltrosCriancas>(chave: K, valor: FiltrosCriancas[K]) => void;
  turmas: TurmaCrianca[];
  aoLimpar: () => void;
  filtrosAtivos: boolean;
};

export function FiltrosCriancas({ edicao, edicoes, aoEscolherEdicao, coordenacao, busca, aoBuscar, filtros, aoFiltrar, turmas, aoLimpar, filtrosAtivos }: Propriedades) {
  const situacoes = coordenacao
    ? [{ valor: "", rotulo: "Todas as situações" }, ...Object.entries(rotulosSituacao).map(([valor, rotulo]) => ({ valor, rotulo }))]
    : [{ valor: "", rotulo: "Todas as situações" }, ...Object.entries(rotulosSituacao).filter(([valor]) => valor !== "NONE").map(([valor, rotulo]) => ({ valor, rotulo }))];
  const faixas = faixasDasTurmas(turmas);
  const extras = [filtros.ageGroup, filtros.ageMin, filtros.ageMax, coordenacao ? filtros.classroomId : "", coordenacao ? filtros.history : ""].filter(Boolean).length;

  return (
    <section className="grid gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-4 shadow-[0_2px_4px_#223b5b05] sm:p-5">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(12rem,0.8fr)_minmax(12rem,0.8fr)]">
        <Campo rotulo="Buscar por nome">
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Entrada value={busca} onChange={(evento) => aoBuscar(evento.target.value)} placeholder="Nome da criança" className="pl-9" aria-label="Buscar criança pelo nome" />
          </div>
        </Campo>
        <Campo rotulo="Edição">
          <Seletor
            valor={edicao.id}
            aoMudar={(valor) => aoEscolherEdicao?.(valor)}
            desabilitado={!aoEscolherEdicao || edicoes.length < 2}
            opcoes={(edicoes.length ? edicoes : [edicao]).map((item) => ({ valor: item.id, rotulo: `${item.name} ${item.year}` }))}
            rotuloAcessivel="Edição de referência"
          />
        </Campo>
        <Campo rotulo="Situação na edição">
          <Seletor valor={filtros.status} aoMudar={(valor) => aoFiltrar("status", valor as FiltrosCriancas["status"])} opcoes={situacoes} />
        </Campo>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Campo rotulo="Ordenação" className="min-w-[14rem] flex-1">
          <Seletor valor={filtros.sort} aoMudar={(valor) => aoFiltrar("sort", valor as FiltrosCriancas["sort"])} opcoes={Object.entries(rotulosOrdenacao).map(([valor, rotulo]) => ({ valor, rotulo }))} />
        </Campo>
        {filtrosAtivos ? <Button type="button" variant="ghost" onClick={aoLimpar}><X aria-hidden />Limpar filtros</Button> : null}
      </div>
      <details className="group rounded-2xl border border-border bg-[#f8fbfe]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-[#344b65]">
          <span className="inline-flex items-center gap-2"><SlidersHorizontal aria-hidden className="size-4 text-brand" />Idade, turma e histórico</span>
          {extras > 0 ? <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-brand-dark">{extras} ativos</span> : <span className="text-xs font-medium text-muted-foreground group-open:hidden">Abrir</span>}
        </summary>
        <div className="grid gap-3 border-t border-border px-4 py-4 md:grid-cols-2 xl:grid-cols-4">
          <Campo rotulo="Faixa da turma">
            <Seletor valor={filtros.ageGroup} aoMudar={(valor) => aoFiltrar("ageGroup", valor)} opcoes={[{ valor: "", rotulo: "Todas as faixas" }, ...faixas.map((faixa) => ({ valor: faixa.valor, rotulo: faixa.rotulo }))]} />
          </Campo>
          <Campo rotulo="Idade mínima">
            <Entrada inputMode="numeric" value={filtros.ageMin} onChange={(evento) => aoFiltrar("ageMin", evento.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="De" />
          </Campo>
          <Campo rotulo="Idade máxima">
            <Entrada inputMode="numeric" value={filtros.ageMax} onChange={(evento) => aoFiltrar("ageMax", evento.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="Até" />
          </Campo>
          {coordenacao ? (
            <Campo rotulo="Turma da edição">
              <Seletor valor={filtros.classroomId} aoMudar={(valor) => aoFiltrar("classroomId", valor)} opcoes={[{ valor: "", rotulo: "Todas as turmas" }, ...turmas.map((turma) => ({ valor: turma.id, rotulo: turma.active === false ? `${turma.name} (inativa)` : turma.name }))]} />
            </Campo>
          ) : null}
          {coordenacao ? (
            <Campo className="md:col-span-2 xl:col-span-2" rotulo="Histórico" descricao="Já participou significa participação confirmada em outra edição. Matrícula cancelada não conta.">
              <Seletor valor={filtros.history} aoMudar={(valor) => aoFiltrar("history", valor as FiltrosCriancas["history"])} opcoes={[{ valor: "", rotulo: "Todo o histórico" }, ...Object.entries(rotulosHistorico).map(([valor, rotulo]) => ({ valor, rotulo }))]} />
            </Campo>
          ) : null}
        </div>
      </details>
      <FiltrosAtivos busca={busca} filtros={filtros} coordenacao={coordenacao} turmas={turmas} aoBuscar={aoBuscar} aoFiltrar={aoFiltrar} />
    </section>
  );
}

function FiltrosAtivos({ busca, filtros, coordenacao, turmas, aoBuscar, aoFiltrar }: Pick<Propriedades, "busca" | "filtros" | "coordenacao" | "turmas" | "aoBuscar" | "aoFiltrar">) {
  const chips: Array<{ id: string; rotulo: string; aoRemover: () => void }> = [];
  if (busca.trim()) chips.push({ id: "q", rotulo: `Nome: ${busca.trim()}`, aoRemover: () => aoBuscar("") });
  if (filtros.status) chips.push({ id: "status", rotulo: rotulosSituacao[filtros.status], aoRemover: () => aoFiltrar("status", "") });
  const faixas = faixasDasTurmas(turmas);
  if (filtros.ageGroup) chips.push({ id: "faixa", rotulo: faixas.find((faixa) => faixa.valor === filtros.ageGroup)?.rotulo ?? "Faixa", aoRemover: () => aoFiltrar("ageGroup", "") });
  if (filtros.ageMin || filtros.ageMax) chips.push({ id: "idade", rotulo: `Idade ${filtros.ageMin || "…"}–${filtros.ageMax || "…"}`, aoRemover: () => { aoFiltrar("ageMin", ""); aoFiltrar("ageMax", ""); } });
  if (coordenacao && filtros.classroomId) chips.push({ id: "turma", rotulo: turmas.find((turma) => turma.id === filtros.classroomId)?.name ?? "Turma", aoRemover: () => aoFiltrar("classroomId", "") });
  if (coordenacao && filtros.history) chips.push({ id: "historico", rotulo: rotulosHistorico[filtros.history], aoRemover: () => aoFiltrar("history", "") });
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
