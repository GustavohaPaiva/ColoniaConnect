import { ChevronDown } from "lucide-react";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SecaoRecolhivel({
  idTitulo,
  titulo,
  descricao,
  icone,
  indicadores,
  acao,
  aberta,
  aoAlternar,
  children,
}: {
  idTitulo: string;
  titulo: string;
  descricao?: string;
  icone?: ReactNode;
  indicadores?: ReactNode;
  acao?: ReactNode;
  aberta: boolean;
  aoAlternar: () => void;
  children: ReactNode;
}) {
  const corpoId = useId();
  return (
    <section
      className="rounded-[22px] border border-[#e2e9f1] bg-white shadow-[0_1px_2px_#18324b08]"
      aria-labelledby={idTitulo}
    >
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-start gap-2.5 rounded-xl text-left focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
          aria-expanded={aberta}
          aria-controls={corpoId}
          onClick={aoAlternar}
        >
          {icone ? (
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand">
              {icone}
            </span>
          ) : null}
          <span className="min-w-0 flex-1">
            <span className="flex items-start justify-between gap-3">
              <span
                id={idTitulo}
                className="text-sm font-bold tracking-[-0.2px] text-[#243b56]"
              >
                {titulo}
              </span>
              <ChevronDown
                aria-hidden
                className={cn(
                  "mt-0.5 size-4 shrink-0 text-[#6d8298] transition-transform duration-300 motion-reduce:transition-none",
                  aberta && "rotate-180",
                )}
              />
            </span>
            {indicadores ? (
              <span className="mt-2 flex flex-wrap gap-1.5">{indicadores}</span>
            ) : null}
            {aberta && descricao ? (
              <span className="mt-1 block text-sm text-[#6d8298]">{descricao}</span>
            ) : null}
          </span>
        </button>
        {acao ? <div className="w-full sm:w-auto">{acao}</div> : null}
      </div>
      <div
        id={corpoId}
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none",
          aberta ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden" inert={!aberta ? true : undefined}>
          <div className="px-4 pb-4 sm:px-5 sm:pb-5">{children}</div>
        </div>
      </div>
    </section>
  );
}

export function IndicadorSecao({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex rounded-full border border-[#d5e6f6] bg-[#f8fbfe] px-2.5 py-1 text-[11px] font-bold text-[#3d5874]">
      {children}
    </span>
  );
}
