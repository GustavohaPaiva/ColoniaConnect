import { useEffect, useRef } from "react";
import { ArrowLeft } from "lucide-react";
import type { VolunteerNote } from "@colonia/shared";
import { resumoNota } from "../voluntarios.notas";

export function DetalheNotaVoluntario({
  nota,
  aoFechar,
}: {
  nota: VolunteerNote;
  aoFechar: () => void;
}) {
  const voltar = useRef<HTMLButtonElement>(null);
  const resumo = resumoNota(nota);

  useEffect(() => {
    voltar.current?.focus();
  }, [nota.id]);

  return (
    <article className="grid gap-3 rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5">
      <button
        ref={voltar}
        type="button"
        onClick={aoFechar}
        aria-expanded
        className="inline-flex h-8 w-fit items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-[#526780] hover:bg-[#eaf3fc] hover:text-brand focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Recolher registro
      </button>
      <header className="grid gap-2">
        <h3 className="text-lg font-bold tracking-[-0.03em] break-words text-[#243b56]">{resumo.titulo}</h3>
        <p className="text-sm text-[#5d738c]">
          {resumo.edicao}. Registrado por {resumo.autor} em {resumo.horario}.
        </p>
      </header>
      <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-[#243b56]">{nota.description}</p>
    </article>
  );
}
