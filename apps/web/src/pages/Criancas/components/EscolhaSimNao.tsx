import { useId } from "react";
import { cn } from "@/lib/utils";

export function EscolhaSimNao({
  nome,
  pergunta,
  valor,
  aoMudar,
  erro,
}: {
  nome: string;
  pergunta: string;
  valor: "" | "sim" | "nao";
  aoMudar: (valor: "sim" | "nao") => void;
  erro?: string;
}) {
  const perguntaId = useId();
  const erroId = erro ? `${nome}-erro` : undefined;
  return (
    <div className="grid gap-3">
      <p
        id={perguntaId}
        className="text-sm font-semibold leading-snug text-[#243b56]"
      >
        {pergunta}
      </p>
      <div
        role="group"
        aria-labelledby={perguntaId}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erroId}
        className="grid grid-cols-2 gap-2 sm:max-w-xs"
      >
        {(["sim", "nao"] as const).map((opcao) => {
          const ativo = valor === opcao;
          return (
            <button
              key={opcao}
              type="button"
              name={nome}
              aria-pressed={ativo}
              onClick={() => aoMudar(opcao)}
              className={cn(
                "min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors",
                "focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-[#287bcd]",
                ativo
                  ? "border-[#1c5490] bg-[#1c5490] text-white shadow-[0_8px_16px_#1c549033]"
                  : "border-[#c5d7ea] bg-white text-[#243b56] hover:border-[#287bcd] hover:bg-[#eaf3fc]",
              )}
            >
              {opcao === "sim" ? "Sim" : "Não"}
            </button>
          );
        })}
      </div>
      {erro ? (
        <p
          id={erroId}
          role="alert"
          className="text-sm font-medium text-feedback-error"
        >
          {erro}
        </p>
      ) : null}
    </div>
  );
}
