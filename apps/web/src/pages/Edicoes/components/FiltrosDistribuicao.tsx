import { Search, X } from "lucide-react";
import { isFinanceTeamName } from "@colonia/shared";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/Campo";
import { Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { cn } from "@/lib/utils";
import {
  opcoesFuncao,
  type FiltrosDistribuicao,
  type OrdemDistribuicao,
} from "../distribuicao.apresentacao";

export function FiltrosDistribuicao({
  filtros,
  ordem,
  turmas,
  equipes,
  aoFiltrar,
  aoOrdenar,
  aoLimpar,
}: {
  filtros: FiltrosDistribuicao;
  ordem: OrdemDistribuicao;
  turmas: ReadonlyArray<{ id: string; name: string; active: boolean }>;
  equipes: ReadonlyArray<{ id: string; name: string; active: boolean }>;
  aoFiltrar: <K extends keyof FiltrosDistribuicao>(
    chave: K,
    valor: FiltrosDistribuicao[K],
  ) => void;
  aoOrdenar: (ordem: OrdemDistribuicao) => void;
  aoLimpar: () => void;
}) {
  const turmasOperacionais = turmas.filter((turma) => turma.active);
  const equipesOperacionais = equipes.filter(
    (equipe) => equipe.active && !isFinanceTeamName(equipe.name),
  );
  const funcaoDe = (valor: string): FiltrosDistribuicao["funcao"] =>
    opcoesFuncao.some((item) => item.id === valor)
      ? (valor as FiltrosDistribuicao["funcao"])
      : "";
  const situacoes = [
    { id: "distribuidos" as const, rotulo: "Distribuídos" },
    { id: "naoDistribuidos" as const, rotulo: "Não distribuídos" },
    { id: "multiplas" as const, rotulo: "Múltiplas participações" },
  ];
  const chips: Array<{ id: string; rotulo: string; aoRemover: () => void }> =
    [];
  if (filtros.nome.trim())
    chips.push({
      id: "nome",
      rotulo: `Nome: ${filtros.nome.trim()}`,
      aoRemover: () => aoFiltrar("nome", ""),
    });
  if (filtros.classroomId)
    chips.push({
      id: "turma",
      rotulo:
        turmas.find((turma) => turma.id === filtros.classroomId)?.name ??
        "Turma",
      aoRemover: () => aoFiltrar("classroomId", ""),
    });
  if (filtros.teamId)
    chips.push({
      id: "equipe",
      rotulo:
        equipes.find((equipe) => equipe.id === filtros.teamId)?.name ??
        "Equipe",
      aoRemover: () => aoFiltrar("teamId", ""),
    });
  if (filtros.funcao)
    chips.push({
      id: "funcao",
      rotulo:
        opcoesFuncao.find((item) => item.id === filtros.funcao)?.rotulo ??
        filtros.funcao,
      aoRemover: () => aoFiltrar("funcao", ""),
    });
  for (const item of situacoes) {
    if (filtros[item.id])
      chips.push({
        id: item.id,
        rotulo: item.rotulo,
        aoRemover: () => aoFiltrar(item.id, false),
      });
  }
  if (ordem !== "az")
    chips.push({
      id: "ordem",
      rotulo: "Nome (Z–A)",
      aoRemover: () => aoOrdenar("az"),
    });

  return (
    <div className="grid gap-3">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(12rem,0.8fr)_minmax(12rem,0.8fr)]">
        <Campo rotulo="Buscar por nome">
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Entrada
              value={filtros.nome}
              onChange={(evento) => aoFiltrar("nome", evento.target.value)}
              placeholder="Nome do voluntário"
              className="pl-9"
              aria-label="Buscar voluntário pelo nome"
            />
          </div>
        </Campo>
        <Campo rotulo="Turma">
          <Seletor
            valor={filtros.classroomId}
            aoMudar={(valor) => aoFiltrar("classroomId", valor)}
            opcoes={[
              { valor: "", rotulo: "Todas as turmas" },
              ...turmasOperacionais.map((turma) => ({
                valor: turma.id,
                rotulo: turma.name,
              })),
            ]}
          />
        </Campo>
        <Campo rotulo="Equipe">
          <Seletor
            valor={filtros.teamId}
            aoMudar={(valor) => aoFiltrar("teamId", valor)}
            opcoes={[
              { valor: "", rotulo: "Todas as equipes" },
              ...equipesOperacionais.map((equipe) => ({
                valor: equipe.id,
                rotulo: equipe.name,
              })),
            ]}
          />
        </Campo>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Função">
          <Seletor
            valor={filtros.funcao}
            aoMudar={(valor) => aoFiltrar("funcao", funcaoDe(valor))}
            opcoes={[
              { valor: "", rotulo: "Todas as funções" },
              ...opcoesFuncao.map((item) => ({
                valor: item.id,
                rotulo: item.rotulo,
              })),
            ]}
          />
        </Campo>
        <Campo rotulo="Ordenação">
          <Seletor
            valor={ordem}
            aoMudar={(valor) => aoOrdenar(valor === "za" ? "za" : "az")}
            opcoes={[
              { valor: "az", rotulo: "Nome (A–Z)" },
              { valor: "za", rotulo: "Nome (Z–A)" },
            ]}
          />
        </Campo>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {situacoes.map((item) => (
          <button
            key={item.id}
            type="button"
            className={cn(
              "min-h-11 rounded-full border px-3 text-sm font-semibold",
              filtros[item.id]
                ? "border-brand bg-brand text-white"
                : "border-[#d5e3f0] bg-white text-[#344b65]",
            )}
            aria-pressed={filtros[item.id]}
            onClick={() => aoFiltrar(item.id, !filtros[item.id])}
          >
            {item.rotulo}
          </button>
        ))}
        <Button type="button" variant="ghost" onClick={aoLimpar}>
          <X aria-hidden />
          Limpar filtros
        </Button>
      </div>
      {chips.length ? (
        <ul className="flex flex-wrap gap-2" aria-label="Filtros ativos">
          {chips.map((chip) => (
            <li key={chip.id}>
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-full border border-[#c5daf0] bg-secondary px-3 py-1 text-xs font-semibold text-brand-dark"
                onClick={chip.aoRemover}
              >
                {chip.rotulo}
                <X aria-hidden className="size-3" />
                <span className="sr-only">Remover filtro</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
