import { ChevronRight, Clock3, Check, History, Minus, Ticket, UserRound, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { enderecoFicha } from "../criancas.endereco";
import { rotulosSituacao, tonsSituacao } from "../criancas.rotulos";
import type { CartaoCrianca as Cartao } from "../criancas.types";

const icones = {
  NONE: Minus,
  WAITLISTED: Clock3,
  RESERVED: Ticket,
  CONFIRMED: Check,
  CANCELLED: X,
} as const;

export function CartaoCrianca({ crianca, edicaoId, aoAbrir }: { crianca: Cartao; edicaoId: string; aoAbrir: (id: string) => void }) {
  const Icone = icones[crianca.status];
  const turma = crianca.classroomName ? `Turma ${crianca.classroomName}` : crianca.status === "NONE" ? "Sem turma nesta edição" : "Sem turma";
  return (
    <a
      href={enderecoFicha(crianca.childId, edicaoId)}
      data-crianca={crianca.childId}
      onClick={(evento) => {
        if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey || evento.button !== 0) return;
        evento.preventDefault();
        aoAbrir(crianca.childId);
      }}
      className="flex h-full flex-col gap-3 rounded-2xl border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b0a] transition-colors hover:border-[#b9d4ee] focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand" aria-hidden>
          <UserRound className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="min-w-0 flex-1 text-[15px] leading-snug font-bold tracking-[-0.2px] text-[#243b56]">{crianca.fullName}</h2>
            <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold", tonsSituacao[crianca.status])}>
              <Icone aria-hidden className="size-3.5" />
              {rotulosSituacao[crianca.status]}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#6d8298]">{crianca.age} anos · {turma}</p>
        </div>
      </div>
      {crianca.participouAntes ? (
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
