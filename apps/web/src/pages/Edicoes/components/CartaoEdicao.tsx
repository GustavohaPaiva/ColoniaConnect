import { CalendarDays, Check, ChevronRight } from "lucide-react";
import { caminhoPublicado } from "@/lib/caminho";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { enderecoEdicao } from "../edicoes.endereco";
import { rotulosSituacaoEdicao, tonsSituacaoEdicao } from "../edicoes.rotulos";
import type { EdicaoResumo } from "../edicoes.types";

export function CartaoEdicao({ edicao, edicaoEmUsoId, podeUsar, aoAbrir, aoUsar }: {
  edicao: EdicaoResumo;
  edicaoEmUsoId: string;
  podeUsar: boolean;
  aoAbrir: (id: string) => void;
  aoUsar: (id: string) => void;
}) {
  const emUso = edicao.id === edicaoEmUsoId;
  const situacao = rotulosSituacaoEdicao[edicao.status];
  return (
    <article className="flex h-full flex-col gap-3 rounded-2xl border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b0a] transition-colors hover:border-[#b9d4ee]">
      <a
        href={caminhoPublicado(enderecoEdicao(edicao.id, edicaoEmUsoId))}
        data-edicao={edicao.id}
        onClick={(evento) => {
          if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey || evento.button !== 0) return;
          evento.preventDefault();
          aoAbrir(edicao.id);
        }}
        className="flex flex-1 flex-col gap-3 focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand" aria-hidden>
            <CalendarDays className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] leading-snug font-bold tracking-[-0.2px] text-[#243b56]">{edicao.name}</h2>
              {emUso ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-brand/20 bg-secondary px-2 py-0.5 text-[11px] font-bold text-brand-dark">
                  <Check className="size-3" aria-hidden />
                  Em uso
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-[#6d8298]">Ano {edicao.year}</p>
          </div>
        </div>
        <span className={cn("inline-flex w-fit rounded-full border px-2.5 py-1 text-[11px] font-bold", tonsSituacaoEdicao[edicao.status])}>
          {situacao}
        </span>
        <p className="text-sm text-[#6d8298]">
          {edicao.operatingDays.length === 0
            ? "Nenhum dia de funcionamento configurado"
            : edicao.operatingDays.length === 1
              ? "1 dia de funcionamento"
              : `${edicao.operatingDays.length} dias de funcionamento`}
        </p>
        <span className="mt-auto inline-flex items-center gap-1 text-sm font-semibold text-brand">
          Ver detalhes
          <ChevronRight aria-hidden className="size-4" />
        </span>
      </a>
      {!emUso && podeUsar ? (
        <Button type="button" variant="outline" className="w-full" onClick={() => aoUsar(edicao.id)}>
          Usar esta edição
        </Button>
      ) : null}
    </article>
  );
}
