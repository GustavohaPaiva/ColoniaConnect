import { Check, Clock3, History, Minus, Ticket, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { rotulosSituacao, tonsSituacao } from "../criancas.rotulos";
import type { CartaoCrianca as Cartao } from "../criancas.types";

const icones = {
  NONE: Minus,
  WAITLISTED: Clock3,
  RESERVED: Ticket,
  CONFIRMED: Check,
  CANCELLED: X,
} as const;

export function CartaoCrianca({ crianca, aoAbrir }: { crianca: Cartao; aoAbrir: (id: string) => void }) {
  const Icone = icones[crianca.status];
  return (
    <article className="flex h-full flex-col gap-4 rounded-[21px] border border-[#e2e9f1] bg-card p-5 shadow-[0_2px_4px_#223b5b05]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base leading-snug font-bold tracking-[-0.3px] text-[#344b65]">{crianca.fullName}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{crianca.age} anos</p>
        </div>
        <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold", tonsSituacao[crianca.status])}>
          <Icone aria-hidden className="size-3.5" />
          {rotulosSituacao[crianca.status]}
        </span>
      </div>
      <p className="text-sm text-[#526780]">{crianca.classroomName ?? (crianca.status === "NONE" ? "Sem turma nesta edição" : "Sem turma")}</p>
      {crianca.participouAntes ? (
        <p className="inline-flex items-center gap-1.5 text-xs text-[#7b8ea5]">
          <History aria-hidden className="size-3.5" />
          Já participou de outra edição
        </p>
      ) : <span className="text-xs text-transparent" aria-hidden>·</span>}
      <Button type="button" variant="outline" className="mt-auto w-full" onClick={() => aoAbrir(crianca.childId)}>Ver ficha</Button>
    </article>
  );
}
