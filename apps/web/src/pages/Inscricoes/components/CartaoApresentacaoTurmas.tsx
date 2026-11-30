import { School } from "lucide-react";
import { CartaoApresentacao } from "@/components/ui/CartaoApresentacao";
import { legendaTurmas } from "../inscricoes.apresentacao";

export function CartaoApresentacaoTurmas({ total, carregando, restrita }: {
  total: number;
  carregando: boolean;
  restrita: boolean;
}) {
  const numero = carregando ? "…" : String(total);
  const legenda = carregando ? "Carregando turmas" : legendaTurmas(total, restrita);
  return (
    <CartaoApresentacao
      idTitulo="turmas-titulo"
      identificacao="ORGANIZAÇÃO DA COLÔNIA"
      titulo="Turmas"
      descricao="Visualize e acompanhe as turmas da Colônia de Férias e a situação das matrículas em cada edição."
      numero={numero}
      legenda={legenda}
      icone={School}
    />
  );
}
