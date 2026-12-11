import { ChevronRight, History, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { linhaParticipacao, situacaoDe } from "../voluntarios.apresentacao";
import { enderecoFicha } from "../voluntarios.endereco";
import { rotulosSituacao, tonsSituacao } from "../voluntarios.rotulos";
import type { CartaoVoluntario as Cartao } from "../voluntarios.types";

export function CartaoVoluntario({ voluntario, edicaoId, aoAbrir }: { voluntario: Cartao; edicaoId: string; aoAbrir: (id: string) => void }) {
  const situacao = situacaoDe(voluntario.participation);
  return (
    <a
      href={enderecoFicha(voluntario.volunteerId, edicaoId)}
      data-voluntario={voluntario.volunteerId}
      onClick={(evento) => {
        if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey || evento.button !== 0) return;
        evento.preventDefault();
        aoAbrir(voluntario.volunteerId);
      }}
      className="flex h-full flex-col gap-3 rounded-2xl border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b0a] transition-colors hover:border-[#b9d4ee] focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand" aria-hidden>
          <UserRound className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="min-w-0 flex-1 text-[15px] leading-snug font-bold tracking-[-0.2px] text-[#243b56]">{voluntario.fullName}</h2>
            <span className={cn("inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold", tonsSituacao[situacao])}>
              {rotulosSituacao[situacao]}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#6d8298]">{linhaParticipacao(voluntario.participation)}</p>
        </div>
      </div>
      {voluntario.hasPriorParticipation ? (
        <p className="inline-flex items-center gap-1.5 text-xs text-[#7b8ea5]">
          <History aria-hidden className="size-3.5" />
          Já participou de outra edição
        </p>
      ) : null}
      <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand">
        Ver ficha
        <ChevronRight aria-hidden className="size-4" />
      </span>
    </a>
  );
}
