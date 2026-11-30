import { Bell, Menu } from "lucide-react";
import { rotulosModulo } from "@/lib/navegacao";
import { cn } from "@/lib/utils";
import type { IdModulo } from "@/types/pagina";

type PropriedadesCabecalho = {
  aoAbrirMenu: () => void;
  modulo: IdModulo;
  anoEdicao?: number;
  somenteLeitura?: boolean;
  situacaoEdicao?: string;
  exibirNotas: boolean;
  aoAlternarNotas: () => void;
  haNotasPendentes: boolean;
};

type ContextoEdicao = {
  tom: string;
  ponto: string;
  completo: string;
  curto: string;
};

function contextoEdicao(ano: number | undefined, somenteLeitura?: boolean, situacao?: string): ContextoEdicao {
  if (ano === undefined) {
    return {
      tom: "border-border bg-[#f4f6f8] text-muted-foreground",
      ponto: "bg-[#9aa6b4]",
      completo: "Sem edição",
      curto: "Sem edição",
    };
  }
  if (somenteLeitura || situacao === "CLOSED") {
    return {
      tom: "border-[#e2e6eb] bg-[#f3f5f7] text-[#66707c]",
      ponto: "bg-[#9aa6b4]",
      completo: `Edição ${ano} · Encerrada`,
      curto: `${ano} · Encerrada`,
    };
  }
  if (situacao === "DRAFT") {
    return {
      tom: "border-[#ead7a4] bg-[#fbf6ea] text-feedback-warning",
      ponto: "bg-feedback-warning",
      completo: `Edição ${ano} · Em preparação`,
      curto: `${ano} · Em preparação`,
    };
  }
  return {
    tom: "border-brand/20 bg-secondary text-brand-dark",
    ponto: "bg-brand",
    completo: `Edição ${ano} · Ativa`,
    curto: `${ano} · Ativa`,
  };
}

export function Cabecalho({ aoAbrirMenu, modulo, anoEdicao, somenteLeitura, situacaoEdicao, exibirNotas, aoAlternarNotas, haNotasPendentes }: PropriedadesCabecalho) {
  const edicao = contextoEdicao(anoEdicao, somenteLeitura, situacaoEdicao);
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-white">
      <div className="mx-auto flex h-12 min-w-0 max-w-[1600px] items-center gap-2 px-[17px] [@media(width>=768px)_and_(width<1101px)]:px-[25px] min-[1101px]:px-[38px]">
        <button
          type="button"
          className="grid size-9 shrink-0 place-items-center rounded-xl border border-border bg-white text-[#7389a2] md:hidden"
          onClick={aoAbrirMenu}
          aria-label="Abrir menu"
        >
          <Menu size={18} />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-[15px] leading-none font-semibold tracking-tight text-foreground">
          {rotulosModulo[modulo]}
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          <span className={cn("inline-flex h-7 min-w-0 max-w-[42vw] items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold sm:max-w-[14rem] md:max-w-none", edicao.tom)}>
            <span className={cn("size-1.5 shrink-0 rounded-full", edicao.ponto)} aria-hidden="true" />
            <span className="min-w-0 truncate md:hidden">{edicao.curto}</span>
            <span className="hidden md:inline">{edicao.completo}</span>
          </span>
          <button
            type="button"
            className="relative grid size-9 shrink-0 place-items-center rounded-xl border border-border bg-white text-[#7389a2]"
            aria-label="Notificações"
            aria-expanded={exibirNotas}
            onClick={aoAlternarNotas}
          >
            <Bell size={18} />
            {haNotasPendentes && <span className="absolute top-1.5 right-1.5 size-[7px] rounded-full border-2 border-white bg-[#e65d66]" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </header>
  );
}
