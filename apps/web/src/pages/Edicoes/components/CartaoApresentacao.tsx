import { ListChecks, Plus } from "lucide-react";
import type { Ref } from "react";
import { CartaoApresentacao as Moldura } from "@/components/ui/CartaoApresentacao";
import { Button } from "@/components/ui/button";

export function CartaoApresentacao({ total, carregando, podeCriar, aoCriar, botaoRef }: {
  total: number;
  carregando: boolean;
  podeCriar: boolean;
  aoCriar: () => void;
  botaoRef: Ref<HTMLButtonElement>;
}) {
  const carregandoContagem = carregando && total === 0;
  return (
    <Moldura
      idTitulo="edicoes-titulo"
      identificacao="GESTÃO DAS EDIÇÕES"
      titulo="Edições"
      descricao="Organize as edições da Colônia de Férias, defina a edição em uso na sessão e configure os dias de funcionamento."
      numero={carregandoContagem ? "…" : String(total)}
      legenda={carregandoContagem ? "Carregando edições" : total === 1 ? "Edição cadastrada" : "Edições cadastradas"}
      icone={ListChecks}
      acao={podeCriar ? (
        <Button ref={botaoRef} type="button" className="w-full shrink-0 sm:w-auto" onClick={aoCriar}>
          <Plus aria-hidden />
          Nova edição
        </Button>
      ) : null}
    />
  );
}
