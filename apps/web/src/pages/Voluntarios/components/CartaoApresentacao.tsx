import { Plus, UsersRound } from "lucide-react";
import type { Ref } from "react";
import { CartaoApresentacao as Moldura } from "@/components/ui/CartaoApresentacao";
import { Button } from "@/components/ui/button";

function rotuloQuantidade(total: number) {
  return total === 1 ? "1 voluntário" : `${total} voluntários`;
}

export function CartaoApresentacao({ total, totalGeral, consultaRestrita, carregando, podeCadastrar, aoCadastrar, botaoRef }: {
  total: number;
  totalGeral: number | null;
  consultaRestrita: boolean;
  carregando: boolean;
  podeCadastrar: boolean;
  aoCadastrar: () => void;
  botaoRef: Ref<HTMLButtonElement>;
}) {
  const carregandoContagem = carregando && total === 0;
  const numero = carregandoContagem ? "…" : String(total);
  const legenda = carregandoContagem
    ? "Carregando voluntários"
    : consultaRestrita
      ? total === 1 ? "Voluntário neste filtro" : "Voluntários neste filtro"
      : total === 1 ? "Voluntário cadastrado" : "Voluntários cadastrados";
  const secundaria = !carregandoContagem && consultaRestrita && totalGeral != null
    ? `Total geral: ${rotuloQuantidade(totalGeral)}`
    : null;
  return (
    <Moldura
      idTitulo="voluntarios-titulo"
      identificacao="CADASTRO PERMANENTE"
      titulo="Voluntários"
      descricao="Consulte e registre as pessoas que colaboram com a colônia. O cadastro não vincula função, equipe nem edição."
      numero={numero}
      legenda={legenda}
      secundaria={secundaria}
      icone={UsersRound}
      acao={podeCadastrar ? (
        <Button ref={botaoRef} type="button" className="w-full shrink-0 sm:w-auto" onClick={aoCadastrar}>
          <Plus aria-hidden />
          Novo voluntário
        </Button>
      ) : null}
    />
  );
}
