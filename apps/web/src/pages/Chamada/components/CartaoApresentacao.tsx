import { ClipboardCheck } from "lucide-react";
import { CartaoApresentacao as Moldura } from "@/components/ui/CartaoApresentacao";
import { destaqueChamada, textoChamada, type ResumoChamadas } from "../chamada.apresentacao";

export function CartaoApresentacao({ papel, carregando, resumo, presentesEquipe, veCriancas }: {
  papel: string;
  carregando: boolean;
  resumo: ResumoChamadas | null;
  presentesEquipe: number | null;
  veCriancas: boolean;
}) {
  const destaque = destaqueChamada(papel, resumo, presentesEquipe, carregando, veCriancas);
  return (
    <Moldura
      idTitulo="chamada-titulo"
      identificacao="ACOMPANHAMENTO DO DIA"
      titulo="Chamada"
      descricao={textoChamada(papel)}
      numero={destaque.numero}
      legenda={destaque.legenda}
      icone={ClipboardCheck}
    />
  );
}
