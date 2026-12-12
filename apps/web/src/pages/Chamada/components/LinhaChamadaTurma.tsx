import { useEffect, useRef } from "react";
import { ChevronRight, School } from "lucide-react";
import type { ChamadaTurma } from "../chamada.types";
import { SeloSituacao } from "./SeloSituacao";

export function LinhaChamadaTurma({ chamada, aoAbrir, focar = false }: {
  chamada: ChamadaTurma;
  aoAbrir: () => void;
  focar?: boolean;
}) {
  const botao = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (focar) botao.current?.focus();
  }, [focar]);

  return (
    <button
      ref={botao}
      type="button"
      onClick={aoAbrir}
      className="flex w-full flex-col gap-3 rounded-[22px] border border-[#e2e9f1] bg-white p-4 text-left shadow-[0_1px_2px_#18324b08] transition-colors hover:border-[#b9d4ee] focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none sm:flex-row sm:items-center sm:justify-between"
    >
      <span className="flex min-w-0 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand" aria-hidden>
          <School className="size-5" />
        </span>
        <span className="min-w-0">
          <span className="block text-[15px] font-bold tracking-[-0.02em] text-[#243b56]">{chamada.name}</span>
          <span className="mt-1 block text-sm text-[#5d738c]">
            {chamada.present} presentes · {chamada.absent} ausentes · {chamada.unmarked} sem marcação
          </span>
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-3 sm:shrink-0 sm:justify-end">
        <SeloSituacao chamada={chamada} />
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand">
          Ver chamada
          <ChevronRight aria-hidden className="size-4" />
        </span>
      </span>
    </button>
  );
}
