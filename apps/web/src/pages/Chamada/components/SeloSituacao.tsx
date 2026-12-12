import { cn } from "@/lib/utils";
import { rotuloSituacao, situacaoChamada } from "../chamada.apresentacao";
import type { ChamadaTurma } from "../chamada.types";

const tons = {
  encerrada: "border-[#c9ead8] bg-[#f3fbf6] text-feedback-success",
  inconsistente: "border-[#f3e2b3] bg-[#fff8e8] text-[#8a6508]",
  pronta: "border-[#d7e6f4] bg-[#eaf3fc] text-brand-dark",
  pendente: "border-[#e2e9f1] bg-[#f8fbfe] text-[#526780]",
  vazia: "border-[#e2e9f1] bg-[#f8fbfe] text-[#526780]",
} as const;

export function SeloSituacao({ chamada }: { chamada: Pick<ChamadaTurma, "closed" | "complete" | "concluded" | "inconsistent" | "present" | "absent" | "unmarked"> }) {
  const situacao = situacaoChamada(chamada);
  return (
    <span className={cn("inline-flex rounded-full border px-3 py-1 text-xs font-semibold", tons[situacao])}>
      {rotuloSituacao[situacao]}
    </span>
  );
}
