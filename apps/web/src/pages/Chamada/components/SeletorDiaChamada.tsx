import { Campo } from "@/components/ui/Campo";
import { Seletor } from "@/components/ui/Seletor";
import { diaPermiteRegistro, opcoesDiaChamada } from "../chamada.apresentacao";

export function SeletorDiaChamada({ diasOficiais, dia, aoMudar }: {
  diasOficiais: readonly string[];
  dia: string;
  aoMudar: (dia: string) => void;
}) {
  const opcoes = opcoesDiaChamada(diasOficiais, dia);
  const oficial = diaPermiteRegistro(diasOficiais, dia);
  return (
    <div className="grid gap-2">
      {opcoes.length ? (
        <Campo rotulo="Dia da colônia">
          <Seletor valor={dia} aoMudar={aoMudar} opcoes={opcoes} rotuloAcessivel="Dia da colônia" />
        </Campo>
      ) : null}
      {diasOficiais.length === 0 ? (
        <p className="text-sm text-[#5d738c]">Não há dias oficiais de funcionamento cadastrados. A consulta continua disponível e nenhum registro novo é gravado.</p>
      ) : null}
      {diasOficiais.length > 0 && !oficial ? (
        <p className="text-sm text-[#5d738c]">Este dia não é um dia oficial de funcionamento. A consulta permanece disponível e os registros existentes não são alterados.</p>
      ) : null}
    </div>
  );
}
