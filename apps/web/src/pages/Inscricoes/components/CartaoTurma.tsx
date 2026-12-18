import { ChevronRight, School } from "lucide-react";
import { caminhoPublicado } from "@/lib/caminho";
import { faixaDaTurma, ocupacaoTurma } from "../inscricoes.apresentacao";
import { enderecoTurma } from "../inscricoes.endereco";
import type { TurmaInscricao } from "../inscricoes.types";

const indicadores = [
  ["Confirmadas", "confirmed"],
  ["Reservadas", "reserved"],
  ["Fila", "waitlisted"],
  ["Limite", "capacity"],
] as const;

export function CartaoTurma({ turma, edicaoId, aoAbrir }: {
  turma: TurmaInscricao;
  edicaoId: string;
  aoAbrir: (id: string) => void;
}) {
  const faixa = faixaDaTurma(turma.name, turma.minAge, turma.maxAge);
  const ocupacao = ocupacaoTurma(turma.confirmed, turma.reserved, turma.capacity);
  return (
    <a
      href={caminhoPublicado(enderecoTurma(turma.id, edicaoId))}
      onClick={(evento) => {
        if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey || evento.button !== 0) return;
        evento.preventDefault();
        aoAbrir(turma.id);
      }}
      className="flex h-full flex-col gap-3 rounded-2xl border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b0a] transition-colors hover:border-[#b9d4ee] focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand" aria-hidden>
          <School className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] leading-snug font-bold tracking-[-0.2px] text-[#243b56]">{turma.name}</h2>
          {faixa ? <p className="mt-1 text-sm text-[#6d8298]">{faixa}</p> : null}
          {turma.active === false ? <p className="mt-1 text-xs font-bold text-[#66707c]">Inativa</p> : null}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {indicadores.map(([rotulo, chave]) => (
          <div key={chave} className="rounded-xl bg-[#f8fbfe] px-2.5 py-2">
            <dt className="text-[11px] font-semibold text-[#6d8298]">{rotulo}</dt>
            <dd className="mt-0.5 text-sm font-bold text-[#243b56]">{turma[chave]}</dd>
          </div>
        ))}
      </dl>
      <div
        className="h-2 overflow-hidden rounded-full bg-secondary"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ocupacao)}
        aria-label={`Vagas ocupadas em ${turma.name}`}
      >
        <span className="block h-full rounded-full bg-brand" style={{ width: `${ocupacao}%` }} />
      </div>
      <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand">
        Ver turma
        <ChevronRight aria-hidden className="size-4" />
      </span>
    </a>
  );
}
