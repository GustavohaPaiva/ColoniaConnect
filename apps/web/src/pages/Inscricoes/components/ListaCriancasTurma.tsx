import { useMemo, useState, type MouseEvent } from "react";
import { Check, ChevronRight, Clock3, Search, Ticket, X } from "lucide-react";
import { caminhoPublicado } from "@/lib/caminho";
import { cn } from "@/lib/utils";
import { enderecoFicha } from "@/pages/Criancas/criancas.endereco";
import { rotulosSituacao, tonsSituacao } from "@/pages/Criancas/criancas.rotulos";
import { ModalRegistrarOcorrencia } from "@/pages/Ocorrencias/components/ModalRegistrarOcorrencia";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { Vazio } from "@/components/ui/Vazio";
import { filtrarCriancasTurma } from "../inscricoes.apresentacao";
import type { CriancaTurma, SituacaoMatricula } from "../inscricoes.types";

const icones = {
  WAITLISTED: Clock3,
  RESERVED: Ticket,
  CONFIRMED: Check,
  CANCELLED: X,
} as const;

const situacoes: Array<{ valor: "" | SituacaoMatricula; rotulo: string }> = [
  { valor: "", rotulo: "Todas as situações" },
  { valor: "WAITLISTED", rotulo: rotulosSituacao.WAITLISTED },
  { valor: "RESERVED", rotulo: rotulosSituacao.RESERVED },
  { valor: "CONFIRMED", rotulo: rotulosSituacao.CONFIRMED },
  { valor: "CANCELLED", rotulo: rotulosSituacao.CANCELLED },
];

function dataMatricula(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(data);
}

function abrirFicha(evento: MouseEvent<HTMLAnchorElement>, edicaoId: string, criancaId: string) {
  if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey || evento.button !== 0) return;
  evento.preventDefault();
  const destino = caminhoPublicado(enderecoFicha(criancaId, edicaoId));
  if (`${window.location.pathname}${window.location.search}` !== destino) {
    window.history.pushState({ modulo: "children", ficha: true }, "", destino);
  }
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function ListaCriancasTurma({ criancas, edicaoId, podeAbrirFicha, podeRegistrarOcorrencia }: {
  criancas: CriancaTurma[];
  edicaoId: string;
  podeAbrirFicha: boolean;
  podeRegistrarOcorrencia: boolean;
}) {
  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState<"" | SituacaoMatricula>("");
  const [ocorrencia, setOcorrencia] = useState<CriancaTurma | null>(null);
  const [aviso, setAviso] = useState("");
  const visiveis = useMemo(() => filtrarCriancasTurma(criancas, busca, situacao), [criancas, busca, situacao]);
  const filtrosAtivos = Boolean(busca.trim() || situacao);

  return (
    <div className="grid gap-4">
      {aviso ? <Aviso>{aviso}</Aviso> : null}
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_16rem]">
        <Campo rotulo="Buscar criança">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#7b8ea5]" aria-hidden />
            <Entrada value={busca} onChange={(evento) => setBusca(evento.target.value)} placeholder="Nome da criança" className="pl-9" />
          </div>
        </Campo>
        <Campo rotulo="Situação da matrícula">
          <Seletor valor={situacao} aoMudar={(valor) => setSituacao(valor as "" | SituacaoMatricula)} opcoes={situacoes} rotuloAcessivel="Filtrar pela situação da matrícula" />
        </Campo>
      </div>
      {criancas.length === 0 ? (
        <Vazio>Nenhuma criança vinculada a esta turma.</Vazio>
      ) : visiveis.length ? (
        <ul className="grid gap-3">
          {visiveis.map((crianca) => {
            const Icone = icones[crianca.status] ?? Clock3;
            const tom = tonsSituacao[crianca.status] ?? tonsSituacao.NONE;
            const matricula = dataMatricula(crianca.registeredAt);
            return (
              <li key={crianca.enrollmentId} className="rounded-2xl border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b0a]">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] leading-snug font-bold tracking-[-0.2px] text-[#243b56]">{crianca.fullName}</h3>
                      <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold", tom)}>
                        <Icone aria-hidden className="size-3.5" />
                        {rotulosSituacao[crianca.status] ?? crianca.status}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[#6d8298]">
                      {crianca.age} anos na data de referência
                      {matricula ? ` · Matrícula em ${matricula}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1">
                    {podeRegistrarOcorrencia && crianca.status === "CONFIRMED" ? (
                      <button
                        type="button"
                        className="inline-flex h-9 items-center justify-center rounded-full px-3 text-sm font-semibold text-[#526780] hover:bg-[#eaf3fc] hover:text-brand focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
                        onClick={() => { setAviso(""); setOcorrencia(crianca); }}
                      >
                        Registrar ocorrência
                      </button>
                    ) : null}
                    {podeAbrirFicha ? (
                      <a
                        href={caminhoPublicado(enderecoFicha(crianca.childId, edicaoId))}
                        onClick={(evento) => abrirFicha(evento, edicaoId, crianca.childId)}
                        className="inline-flex h-9 items-center justify-center gap-1 rounded-full px-3 text-sm font-semibold text-brand hover:bg-[#eaf3fc] focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
                      >
                        Abrir ficha
                        <ChevronRight aria-hidden className="size-4" />
                      </a>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Vazio>{filtrosAtivos ? "Nenhuma criança encontrada com esses filtros." : "Nenhuma criança vinculada a esta turma."}</Vazio>
      )}
      {ocorrencia ? (
        <ModalRegistrarOcorrencia
          edicaoId={edicaoId}
          enrollmentId={ocorrencia.enrollmentId}
          crianca={ocorrencia.fullName}
          aoFechar={() => setOcorrencia(null)}
          aoConcluir={() => {
            setOcorrencia(null);
            setAviso(`Ocorrência registrada para ${ocorrencia.fullName}.`);
          }}
        />
      ) : null}
    </div>
  );
}
