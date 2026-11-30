import { Plus, Users } from "lucide-react";
import type { Ref } from "react";
import { Button } from "@/components/ui/button";

function rotuloQuantidade(total: number, singular: string, plural: string) {
  return total === 1 ? `1 ${singular}` : `${total} ${plural}`;
}

export function CartaoApresentacao({ total, totalGeral, consultaRestrita, carregando, turma, podeCadastrar, aoCadastrar, botaoRef }: {
  total: number;
  totalGeral: number | null;
  consultaRestrita: boolean;
  carregando: boolean;
  turma: boolean;
  podeCadastrar: boolean;
  aoCadastrar: () => void;
  botaoRef: Ref<HTMLButtonElement>;
}) {
  const carregandoContagem = carregando && total === 0;
  const numero = carregandoContagem ? "…" : String(total);
  const legenda = carregandoContagem
    ? "Carregando crianças"
    : consultaRestrita
      ? total === 1 ? "Criança neste filtro" : "Crianças neste filtro"
      : turma
        ? total === 1 ? "Criança na sua turma" : "Crianças na sua turma"
        : total === 1 ? "Criança cadastrada" : "Crianças cadastradas";
  const secundaria = !carregandoContagem && consultaRestrita && totalGeral != null
    ? turma
      ? `Na sua turma: ${rotuloQuantidade(totalGeral, "criança", "crianças")}`
      : `Total geral: ${rotuloQuantidade(totalGeral, "criança", "crianças")}`
    : null;
  return (
    <section
      aria-labelledby="criancas-titulo"
      className="relative overflow-hidden rounded-[28px] border border-[#d5e6f6] bg-[radial-gradient(ellipse_at_100%_0%,#d7ebfc_0%,transparent_42%),radial-gradient(ellipse_at_0%_120%,#e7f3fd_0%,transparent_46%),linear-gradient(135deg,#f4f9ff_0%,#ffffff_62%)] p-6 shadow-[0_10px_30px_#1c549012] sm:p-8"
    >
      <span aria-hidden className="pointer-events-none absolute -top-16 -right-8 size-48 rounded-full bg-[#d7ebfc]/80" />
      <span aria-hidden className="pointer-events-none absolute -bottom-24 left-1/3 size-44 rounded-full bg-[#e8f3fd]" />
      <span aria-hidden className="pointer-events-none absolute top-8 right-[18%] hidden size-2 rounded-full bg-[#8ebceb] sm:block" />
      <span aria-hidden className="pointer-events-none absolute top-16 right-[22%] hidden size-1.5 rounded-full bg-[#c5dff3] sm:block" />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-[11px] font-bold tracking-[0.18em] text-brand">GESTÃO DE MATRÍCULAS</p>
          <h2 id="criancas-titulo" className="mt-2 text-[1.85rem] leading-none font-bold tracking-[-0.04em] text-[#243b56] sm:text-4xl">Crianças</h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#5d738c]">Consulte, organize e gerencie os cadastros e matrículas das crianças da Colônia de Férias.</p>
        </div>
        {podeCadastrar ? (
          <Button ref={botaoRef} type="button" className="w-full shrink-0 sm:w-auto" onClick={aoCadastrar}>
            <Plus aria-hidden />
            Nova matrícula
          </Button>
        ) : null}
      </div>
      <div className="relative mt-6 flex items-center gap-4 rounded-[20px] border border-[#d7e6f4] bg-white/80 px-4 py-3.5 shadow-[0_8px_24px_#1c54900c] sm:px-5" aria-live="polite">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#eaf3fc] text-brand">
          <Users size={22} aria-hidden />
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
