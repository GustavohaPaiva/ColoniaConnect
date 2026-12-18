import { useEffect, useRef } from "react";
import { ArrowLeft } from "lucide-react";
import type { ChamadaTurma, StatusPresenca } from "../chamada.types";
import { CartaoChamadaTurma } from "./CartaoChamadaTurma";

export function DetalheChamadaTurma({ chamada, rotuloVoltar, aoFechar, podeRegistrar, podeEncerrar, podeReabrir, aoMarcar, aoEncerrar, aoReabrir }: {
  chamada: ChamadaTurma;
  rotuloVoltar: string;
  aoFechar: () => void;
  podeRegistrar: boolean;
  podeEncerrar: boolean;
  podeReabrir: boolean;
  aoMarcar: (enrollmentId: string, status: Exclude<StatusPresenca, null>) => Promise<void>;
  aoEncerrar: () => Promise<void>;
  aoReabrir: (justificativa: string) => Promise<void>;
}) {
  const voltar = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    voltar.current?.focus();
  }, [chamada.id]);

  return (
    <div className="grid gap-3">
      <button
        ref={voltar}
        type="button"
        onClick={aoFechar}
        className="inline-flex h-8 w-fit items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-[#526780] hover:bg-[#eaf3fc] hover:text-brand focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        {rotuloVoltar}
      </button>
      <CartaoChamadaTurma
        chamada={chamada}
        podeRegistrar={podeRegistrar}
        podeEncerrar={podeEncerrar}
        podeReabrir={podeReabrir}
        aoMarcar={aoMarcar}
        aoEncerrar={aoEncerrar}
        aoReabrir={aoReabrir}
      />
    </div>
  );
}
