import { useState } from "react";
import type { ViewerEdition } from "@colonia/shared";
import { useRecurso } from "@/hooks/useRecurso";
import { listarEdicoes } from "../edicoes.api";
import { useEnderecoEdicao } from "./useEnderecoEdicao";

export function useEdicoes(edicao: ViewerEdition) {
  const coordenacao = edicao.role === "COORDINATION";
  const lista = useRecurso(() => coordenacao ? listarEdicoes() : Promise.resolve([]), [coordenacao, edicao.id]);
  const endereco = useEnderecoEdicao(edicao.id);
  const [modalAberto, setModalAberto] = useState(false);
  const [aviso, setAviso] = useState("");

  return {
    coordenacao,
    itens: lista.dados ?? [],
    carregando: lista.carregando,
    erro: lista.erro,
    recarregar: lista.recarregar,
    edicaoFichaId: endereco.edicaoFichaId,
    abrirFicha: endereco.abrir,
    fecharFicha: endereco.fechar,
    modalAberto,
    abrirModal: () => setModalAberto(true),
    fecharModal: () => setModalAberto(false),
    aviso,
    definirAviso: setAviso,
  };
}
