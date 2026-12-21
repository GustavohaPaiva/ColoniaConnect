import { Campo } from "@/components/ui/Campo";
import { Seletor } from "@/components/ui/Seletor";
import { Vazio } from "@/components/ui/Vazio";
import { opcoesDiaCronograma } from "../cronograma.apresentacao";

export function SeletorDiaCronograma({
  diasOficiais,
  dia,
  aoMudar,
}: {
  diasOficiais: readonly string[];
  dia: string;
  aoMudar: (dia: string) => void;
}) {
  const opcoes = opcoesDiaCronograma(diasOficiais);
  if (!opcoes.length) {
    return <Vazio>Esta edição ainda não tem dias de funcionamento cadastrados.</Vazio>;
  }
  return (
    <Campo rotulo="Dia da colônia">
      <Seletor
        valor={dia}
        aoMudar={aoMudar}
        opcoes={opcoes}
        rotuloAcessivel="Dia da colônia"
      />
    </Campo>
  );
}
