import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { celulasDoMesNoAno, podeSelecionarDia, rotuloDataCompleta, tituloMesEdicao } from "../edicoes.apresentacao";

const CABECALHO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;

export function CalendarioDiasColonia({ ano, selecionados, somenteLeitura, aoAlternar }: {
  ano: number;
  selecionados: readonly string[];
  somenteLeitura?: boolean;
  aoAlternar: (iso: string) => void;
}) {
  const [mes, setMes] = useState(0);
  const selecionadosSet = useMemo(() => new Set(selecionados), [selecionados]);
  const celulas = useMemo(() => celulasDoMesNoAno(ano, mes), [ano, mes]);
  const resumo = useMemo(() => [...selecionados].sort(), [selecionados]);
  const tituloMes = tituloMesEdicao(ano, mes);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(16rem,0.8fr)]">
      <div className="rounded-[22px] border border-[#e2e9f1] bg-[#f8fbfe] p-3 sm:p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" className="size-9 shrink-0 px-0" aria-label="Mês anterior" disabled={mes === 0} onClick={() => setMes((valor) => Math.max(0, valor - 1))}>
            <ChevronLeft className="size-4" />
          </Button>
          <p className="text-sm font-bold text-[#243b56]">{tituloMes}</p>
          <Button type="button" variant="ghost" className="size-9 shrink-0 px-0" aria-label="Próximo mês" disabled={mes === 11} onClick={() => setMes((valor) => Math.min(11, valor + 1))}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[#6d8298]">
          {CABECALHO.map((dia) => <span key={dia} className="py-1">{dia}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {celulas.map((celula) => {
            const selecionavel = celula.noMes && podeSelecionarDia(celula.iso, ano);
            const marcado = selecionadosSet.has(celula.iso);
            const dia = Number(celula.iso.slice(8, 10));
            return (
              <button
                key={celula.iso + String(celula.noMes)}
                type="button"
                disabled={!selecionavel || somenteLeitura}
                aria-pressed={marcado}
                aria-label={selecionavel ? rotuloDataCompleta(celula.iso) : undefined}
                onClick={() => selecionavel && aoAlternar(celula.iso)}
                className={cn(
                  "aspect-square rounded-xl text-sm font-semibold transition-colors focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none",
                  !celula.noMes && "invisible",
                  celula.noMes && !selecionavel && "cursor-not-allowed text-[#b7c3d1]",
                  selecionavel && !marcado && "bg-white text-[#344b65] hover:border hover:border-[#aec8e0]",
                  marcado && "bg-brand text-white shadow-[0_8px_18px_#287bcd33]",
                )}
              >
                {celula.noMes ? dia : null}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[#6d8298]">
          Somente sábados e domingos de {ano} podem ser escolhidos. Dias de segunda a sexta permanecem bloqueados.
        </p>
      </div>
      <div className="rounded-[22px] border border-[#e2e9f1] bg-white p-4">
        <h3 className="text-sm font-bold text-[#243b56]">Resumo cronológico</h3>
        {resumo.length ? (
          <ol className="mt-3 grid gap-2">
            {resumo.map((iso) => (
              <li key={iso} className="flex items-center justify-between gap-2 rounded-xl bg-[#f8fbfe] px-3 py-2 text-sm">
                <span className="font-semibold text-[#243b56]">{rotuloDataCompleta(iso)}</span>
                {!somenteLeitura ? (
                  <button type="button" className="text-xs font-semibold text-brand hover:underline" onClick={() => aoAlternar(iso)}>
                    Remover
                  </button>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 text-sm text-[#6d8298]">Nenhuma data selecionada ainda.</p>
        )}
      </div>
    </div>
  );
}
