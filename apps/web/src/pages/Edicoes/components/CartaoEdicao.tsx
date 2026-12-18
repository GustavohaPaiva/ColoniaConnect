import { CalendarDays, Check, ChevronRight } from "lucide-react";
import { caminhoPublicado } from "@/lib/caminho";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { diasRegistrados, rotuloDataCurta } from "../edicoes.apresentacao";
import { enderecoEdicao } from "../edicoes.endereco";
import { rotulosSituacaoEdicao, tonsSituacaoEdicao } from "../edicoes.rotulos";
import type { EdicaoResumo } from "../edicoes.types";

export function CartaoEdicao({ edicao, edicaoEmUsoId, podeUsar, podeExcluir, aoAbrir, aoUsar, aoExcluir }: {
  edicao: EdicaoResumo;
  edicaoEmUsoId: string;
  podeUsar: boolean;
  podeExcluir: boolean;
  aoAbrir: (id: string) => void;
  aoUsar: (id: string) => void;
  aoExcluir: (edicao: EdicaoResumo) => void;
}) {
  const emUso = edicao.id === edicaoEmUsoId;
  const historica = edicao.status === "CLOSED" && !podeUsar;
  const situacao = rotulosSituacaoEdicao[edicao.status];
  const dias = diasRegistrados(edicao.operatingDays);
  const cabecalho = (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand" aria-hidden>
            <CalendarDays className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] leading-snug font-bold tracking-[-0.2px] break-words text-[#243b56]">{edicao.name}</h2>
            <p className="mt-1 text-sm text-[#6d8298]">Ano {edicao.year}</p>
            {emUso ? (
              <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-brand/20 bg-secondary px-2 py-0.5 text-[11px] font-bold text-brand-dark">
                <Check className="size-3" aria-hidden />
                Em uso
              </span>
            ) : null}
          </div>
        </div>
        <span className={cn("ml-auto inline-flex h-fit shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap", tonsSituacaoEdicao[edicao.status])}>
          {situacao}
        </span>
      </div>
      {dias.length === 0 ? (
        <p className="text-sm text-[#6d8298]">Nenhum dia de funcionamento configurado</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5" aria-label="Dias de funcionamento">
          {dias.map((iso) => (
            <li key={iso} className="rounded-full border border-[#e2e9f1] bg-[#f8fbfe] px-2 py-0.5 text-xs font-semibold text-[#344b65]">
              {rotuloDataCurta(iso)}
            </li>
          ))}
        </ul>
      )}
      {historica ? (
        <p className="text-sm text-[#6d8298]">Edição encerrada. O acesso operacional foi revogado e os registros permanecem.</p>
      ) : (
        <span className="mt-auto inline-flex items-center gap-1 text-sm font-semibold text-brand">
          Ver detalhes
          <ChevronRight aria-hidden className="size-4" />
        </span>
      )}
    </>
  );
  return (
    <article className="flex h-full flex-col gap-3 rounded-2xl border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b0a] transition-colors hover:border-[#b9d4ee]">
      {historica ? (
        <div className="flex flex-1 flex-col gap-3" data-edicao={edicao.id}>{cabecalho}</div>
      ) : (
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
          {cabecalho}
        </a>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        {!emUso && podeUsar ? (
          <Button type="button" variant="outline" className="w-full" onClick={() => aoUsar(edicao.id)}>
            Usar esta edição
          </Button>
        ) : null}
        {podeExcluir ? (
        <Button type="button" variant="outline" className="w-full" onClick={() => aoExcluir(edicao)}>
          Excluir edição
        </Button>
        ) : null}
      </div>
    </article>
  );
}
