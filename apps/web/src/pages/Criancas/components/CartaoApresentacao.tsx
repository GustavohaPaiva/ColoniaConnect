import { Plus, Users } from "lucide-react";
import type { Ref } from "react";
import { CartaoApresentacao as Moldura } from "@/components/ui/CartaoApresentacao";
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
    <Moldura
      idTitulo="criancas-titulo"
      identificacao="GESTÃO DE MATRÍCULAS"
      titulo="Crianças"
      descricao="Consulte, organize e gerencie os cadastros e matrículas das crianças da Colônia de Férias."
      numero={numero}
      legenda={legenda}
      secundaria={secundaria}
      icone={Users}
      acao={podeCadastrar ? (
        <Button ref={botaoRef} type="button" className="w-full shrink-0 sm:w-auto" onClick={aoCadastrar}>
          <Plus aria-hidden />
          Nova matrícula
        </Button>
      ) : null}
    />
  );
}
