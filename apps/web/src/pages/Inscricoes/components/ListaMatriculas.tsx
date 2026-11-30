import type { EnrollmentPage } from "@colonia/shared";
import { Check, Clock3, Ticket, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { rotulosSituacao, tonsSituacao } from "@/pages/Criancas/criancas.rotulos";

const icones = {
  WAITLISTED: Clock3,
  RESERVED: Ticket,
  CONFIRMED: Check,
  CANCELLED: X,
} as const;

type Item = EnrollmentPage["items"][number];

export function ListaMatriculas({ itens, podeGerir, aoExecutar }: {
  itens: Item[];
  podeGerir: boolean;
  aoExecutar: (id: string, acao: string) => void;
}) {
  return (
    <ol className="grid list-none gap-3 p-0">
      {itens.map((item, indice) => {
        const Icone = icones[item.status];
        return (
          <li key={item.id} className="flex flex-col gap-3 rounded-2xl border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b0a] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-sm font-bold text-brand" aria-hidden>
                {indice + 1}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="min-w-0 text-[15px] leading-snug font-bold tracking-[-0.2px] text-[#243b56]">
                    <span className="sr-only">Posição {indice + 1}. </span>
                    {item.child.fullName}
                  </h3>
                  <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold", tonsSituacao[item.status])}>
                    <Icone aria-hidden className="size-3.5" />
                    {rotulosSituacao[item.status]}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[#6d8298]">{item.classroom?.name ?? "Sem turma"}</p>
              </div>
            </div>
            {podeGerir && (item.status === "WAITLISTED" || item.status === "RESERVED") ? (
              <div className="flex flex-wrap gap-2 sm:shrink-0">
                {item.status === "WAITLISTED" ? <Button onClick={() => aoExecutar(item.id, "offer")}>Reservar vaga</Button> : null}
                {item.status === "RESERVED" ? <Button onClick={() => aoExecutar(item.id, "accept")}>Confirmar</Button> : null}
                {item.status === "RESERVED" ? <Button variant="outline" onClick={() => aoExecutar(item.id, "refuse")}>Recusa</Button> : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
