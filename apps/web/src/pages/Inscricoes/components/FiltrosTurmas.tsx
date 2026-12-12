import type { ViewerEdition } from "@colonia/shared";
import { Campo } from "@/components/ui/Campo";
import { Seletor } from "@/components/ui/Seletor";
import { rotuloEdicao } from "../inscricoes.apresentacao";

export function FiltrosTurmas({
  edicao,
  edicoes,
  aoEscolherEdicao,
}: {
  edicao: ViewerEdition;
  edicoes: ViewerEdition[];
  aoEscolherEdicao?: (id: string) => void;
}) {
  const opcoes = (edicoes.length ? edicoes : [edicao]).map((item) => ({
    valor: item.id,
    rotulo: rotuloEdicao(item.name, item.year),
  }));
  return (
    <section className="rounded-[21px] border border-[#e2e9f1] bg-card p-4 shadow-[0_2px_4px_#223b5b05] sm:p-5">
      <Campo rotulo="Edição" className="w-full">
        <Seletor
          valor={edicao.id}
          aoMudar={(valor) => aoEscolherEdicao?.(valor)}
          desabilitado={!aoEscolherEdicao || opcoes.length < 2}
          opcoes={opcoes}
          rotuloAcessivel="Edição de referência"
        />
      </Campo>
    </section>
  );
}
