import { ChevronRight } from "lucide-react";
import type { VolunteerNote } from "@colonia/shared";
import { resumoNota } from "../voluntarios.notas";

export function LinhaNotaVoluntario({
  nota,
  aoAbrir,
}: {
  nota: VolunteerNote;
  aoAbrir: () => void;
}) {
  const resumo = resumoNota(nota);
  return (
    <button
      type="button"
      onClick={aoAbrir}
      aria-expanded={false}
      className="flex w-full flex-col gap-3 rounded-[22px] border border-[#e2e9f1] bg-white p-4 text-left shadow-[0_1px_2px_#18324b08] transition-colors hover:border-[#b9d4ee] focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none sm:flex-row sm:items-center sm:justify-between"
    >
      <span className="min-w-0">
        <span className="block text-[15px] font-bold tracking-[-0.02em] break-words text-[#243b56]">{resumo.titulo}</span>
        <span className="mt-1 block text-sm text-[#5d738c]">
          {resumo.autor} · {resumo.horario} · {resumo.edicao}
        </span>
      </span>
      <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand sm:shrink-0">
        Ver registro
        <ChevronRight aria-hidden className="size-4" />
      </span>
    </button>
  );
}
