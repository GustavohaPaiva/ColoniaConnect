import { isPreparatoryDate, todayInSaoPaulo } from "@colonia/shared";
import { useEffect, useId, useRef } from "react";
import { Vazio } from "@/components/ui/Vazio";
import { cn } from "@/lib/utils";
import { rotuloDiaColonia } from "../painel.apresentacao";

export function SeletorDiaPainel({
  dias,
  dia,
  aoMudar,
}: {
  dias: string[];
  dia: string;
  aoMudar: (dia: string) => void;
}) {
  const rotuloId = useId();
  const faixa = useRef<HTMLDivElement>(null);
  const hoje = todayInSaoPaulo();

  const assinatura = dias.join(",");
  useEffect(() => {
    faixa.current
      ?.querySelector<HTMLElement>("[aria-checked='true']")
      ?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [dia, assinatura]);

  return (
    <section className="grid min-w-0 gap-1.5">
      <p
        id={rotuloId}
        className="text-xs leading-[1.3] font-[550] text-[#687f99]"
      >
        Dia da colônia
      </p>
      {dias.length === 0 ? (
        <Vazio>Esta edição não tem dias oficiais cadastrados.</Vazio>
      ) : (
        <div className="min-w-0 w-full rounded-2xl border border-[#e2e9f1] bg-white p-2 shadow-[0_1px_2px_#18324b0a] sm:p-2.5">
          <div
            ref={faixa}
            role="radiogroup"
            aria-labelledby={rotuloId}
            className="flex w-full min-w-0 snap-x gap-1.5 overflow-x-auto overscroll-x-contain px-0.5 py-1 md:overflow-visible"
          >
            {dias.map((iso) => {
              const itemRotulo = rotuloDiaColonia(iso);
              const ativo = iso === dia;
              const eHoje = iso === hoje;
              const preparacao = isPreparatoryDate(iso);
              const nome = itemRotulo?.acessivel ?? iso;
              return (
                <button
                  key={iso}
                  type="button"
                  role="radio"
                  aria-checked={ativo}
                  aria-label={[nome, preparacao ? "preparação" : "", eHoje ? "hoje" : ""]
                    .filter(Boolean)
                    .join(", ")}
                  className={cn(
                    "flex min-h-[5.75rem] min-w-[5.25rem] shrink-0 snap-start flex-col items-center justify-center rounded-xl px-2.5 py-2 text-center focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none md:min-w-0 md:grow md:shrink md:basis-0",
                    ativo
                      ? "bg-brand text-white"
                      : "bg-[#f8fbfe] text-[#344b65] shadow-[inset_0_0_0_1.5px_#d5e3f0] hover:bg-white hover:shadow-[inset_0_0_0_1.5px_#8ebbe0]",
                  )}
                  onClick={() => aoMudar(iso)}
                >
                  <span
                    className={cn(
                      "text-[11px] font-bold tracking-wide",
                      ativo ? "text-white/90" : "text-[#6d8298]",
                    )}
                  >
                    {itemRotulo?.semana}
                  </span>
                  <span
                    className={cn(
                      "mt-1 text-[1.35rem] leading-none font-bold tabular-nums",
                      ativo ? "text-white" : "text-[#243b56]",
                    )}
                  >
                    {itemRotulo?.dia}
                  </span>
                  <span
                    className={cn(
                      "mt-1 text-[11px] font-semibold",
                      ativo ? "text-white/80" : "text-[#8aa0b5]",
                    )}
                  >
                    {itemRotulo?.mes}
                  </span>
                  {preparacao ? (
                    <span
                      className={cn(
                        "mt-1 text-[10px] font-semibold tracking-wide",
                        ativo ? "text-white/75" : "text-[#8aa0b5]",
                      )}
                    >
                      Preparação
                    </span>
                  ) : null}
                  {eHoje ? (
                    <span
                      className={cn(
                        "mt-1.5 size-1.5 rounded-full",
                        ativo ? "bg-white" : "bg-brand",
                      )}
                      aria-hidden
                    />
                  ) : (
                    <span className="mt-1.5 size-1.5" aria-hidden />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
