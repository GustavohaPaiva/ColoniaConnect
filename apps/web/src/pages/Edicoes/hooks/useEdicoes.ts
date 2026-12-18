import { useState } from "react";
import type { ViewerEdition } from "@colonia/shared";
import { permite } from "@/lib/permissoes";
import { useRecurso } from "@/hooks/useRecurso";
import { listarEdicoes } from "../edicoes.api";
import { useEnderecoEdicao } from "./useEnderecoEdicao";

export function useEdicoes(edicao: ViewerEdition | null, coordenacaoGeral = false) {
  const coordenacao = coordenacaoGeral || Boolean(edicao && (permite(edicao, "editions:read") || permite(edicao, "access:manage")));
  const podeCriar = coordenacaoGeral || Boolean(edicao && permite(edicao, "editions:create"));
  const podeExcluir = coordenacaoGeral || Boolean(edicao && permite(edicao, "editions:delete"));
  const lista = useRecurso(() => coordenacao ? listarEdicoes() : Promise.resolve([]), [coordenacao, edicao?.id ?? ""]);
  const endereco = useEnderecoEdicao(edicao?.id ?? "");
  const [modalAberto, setModalAberto] = useState(false);
  const [aviso, setAviso] = useState("");

  return {
    coordenacao,
    podeCriar,
    podeExcluir,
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
