import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function CartaoApresentacao({ idTitulo, identificacao, titulo, descricao, numero, legenda, secundaria, icone: Icone, acao }: {
  idTitulo: string;
  identificacao: string;
  titulo: string;
  descricao: string;
  numero: string;
  legenda: string;
  secundaria?: string | null;
  icone: LucideIcon;
  acao?: ReactNode;
}) {
  return (
    <section
      aria-labelledby={idTitulo}
      className="relative overflow-hidden rounded-[28px] border border-[#d5e6f6] bg-[radial-gradient(ellipse_at_100%_0%,#d7ebfc_0%,transparent_42%),radial-gradient(ellipse_at_0%_120%,#e7f3fd_0%,transparent_46%),linear-gradient(135deg,#f4f9ff_0%,#ffffff_62%)] p-6 shadow-[0_10px_30px_#1c549012] sm:p-8"
    >
      <span aria-hidden className="pointer-events-none absolute -top-16 -right-8 size-48 rounded-full bg-[#d7ebfc]/80" />
      <span aria-hidden className="pointer-events-none absolute -bottom-24 left-1/3 size-44 rounded-full bg-[#e8f3fd]" />
      <span aria-hidden className="pointer-events-none absolute top-8 right-[18%] hidden size-2 rounded-full bg-[#8ebceb] sm:block" />
      <span aria-hidden className="pointer-events-none absolute top-16 right-[22%] hidden size-1.5 rounded-full bg-[#c5dff3] sm:block" />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-[11px] font-bold tracking-[0.18em] text-brand">{identificacao}</p>
          <h2 id={idTitulo} className="mt-2 text-[1.85rem] leading-none font-bold tracking-[-0.04em] text-[#243b56] sm:text-4xl">{titulo}</h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#5d738c]">{descricao}</p>
        </div>
        {acao}
      </div>
      <div className="relative mt-6 flex items-center gap-4 rounded-[20px] border border-[#d7e6f4] bg-white/80 px-4 py-3.5 shadow-[0_8px_24px_#1c54900c] sm:px-5" aria-live="polite">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#eaf3fc] text-brand">
          <Icone size={22} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[1.75rem] leading-none font-bold tracking-[-0.03em] text-[#243b56]">{numero}</p>
          <p className="mt-1 text-sm text-[#5d738c]">{legenda}</p>
          {secundaria ? <p className="mt-1 text-xs font-semibold text-brand-dark">{secundaria}</p> : null}
        </div>
      </div>
    </section>
  );
}
