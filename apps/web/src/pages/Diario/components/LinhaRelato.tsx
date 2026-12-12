import { useEffect, useRef } from "react";
import { ChevronRight } from "lucide-react";
import { classesLinhaRelato, resumoRelato } from "../diario.apresentacao";
import type { RelatoResumo } from "../diario.types";

export function LinhaRelato({ relato, aoAbrir, focar = false }: {
  relato: RelatoResumo;
  aoAbrir: () => void;
  focar?: boolean;
}) {
  const botao = useRef<HTMLButtonElement>(null);
  const resumo = resumoRelato(relato);

  useEffect(() => {
    if (focar) botao.current?.focus();
  }, [focar]);

  return (
    <button
      ref={botao}
      type="button"
      onClick={aoAbrir}
      aria-expanded={false}
      className={classesLinhaRelato}
    >
      <span className="min-w-0">
        <span className="block text-[15px] font-bold tracking-[-0.02em] break-words text-[#243b56]">{resumo.titulo}</span>
        <span className="mt-1 block text-sm text-[#5d738c]">
          {resumo.autor} · {resumo.horario}
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-3 sm:shrink-0 sm:justify-end">
        {resumo.retirado ? <span className="rounded-full border border-[#d7e6f4] bg-[#f8fbfe] px-2.5 py-1 text-xs font-semibold text-[#526780]">Retirado</span> : null}
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand">
          Ver relato
          <ChevronRight aria-hidden className="size-4" />
        </span>
      </span>
    </button>
  );
}
