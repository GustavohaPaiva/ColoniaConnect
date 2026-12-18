import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";

export function SemEdicoes({ coordenacao, aoAdministrar }: {
  coordenacao: boolean;
  aoAdministrar: () => void;
}) {
  return (
    <section className="rounded-[22px] border border-[#e2e9f1] bg-white p-5 shadow-[0_1px_2px_#18324b08] sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand" aria-hidden>
          <CalendarDays className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-[-0.02em] text-[#243b56]">Não há edições disponíveis.</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#526780]">
            {coordenacao
              ? "A coordenação geral pode criar a próxima edição. O acesso operacional da edição encerrada não volta."
              : "Sua conta continua ativa. Quando uma edição for liberada para você, ela aparece aqui."}
          </p>
        </div>
      </div>
      {coordenacao ? (
        <Button type="button" className="mt-4 w-full sm:w-auto" onClick={aoAdministrar}>
          Administrar edições
        </Button>
      ) : null}
    </section>
  );
}
