import { useEffect, useState } from "react";
import { caminhoPublicado } from "@/lib/caminho";
import { enderecoEdicao, lerEnderecoEdicao } from "../edicoes.endereco";

export function useEnderecoEdicao(edicaoSessaoId: string) {
  const [edicaoFichaId, setEdicaoFichaId] = useState(() => lerEnderecoEdicao(window.location.pathname, window.location.search).edicaoFichaId);

  useEffect(() => {
    const aoNavegar = () => setEdicaoFichaId(lerEnderecoEdicao(window.location.pathname, window.location.search).edicaoFichaId);
    window.addEventListener("popstate", aoNavegar);
    return () => window.removeEventListener("popstate", aoNavegar);
  }, []);

  useEffect(() => {
    if (!edicaoFichaId) return;
    const atual = lerEnderecoEdicao(window.location.pathname, window.location.search);
    if (atual.edicaoFichaId !== edicaoFichaId) return;
    const destino = caminhoPublicado(enderecoEdicao(edicaoFichaId, edicaoSessaoId));
    if (`${window.location.pathname}${window.location.search}` !== destino) {
      window.history.replaceState(window.history.state ?? { modulo: "editControl" }, "", destino);
    }
  }, [edicaoSessaoId, edicaoFichaId]);

  function abrir(id: string) {
    setEdicaoFichaId(id);
    const destino = caminhoPublicado(enderecoEdicao(id, edicaoSessaoId));
    if (`${window.location.pathname}${window.location.search}` !== destino) {
      window.history.pushState({ modulo: "editControl", edicaoFicha: true }, "", destino);
    }
  }

  function fechar() {
    setEdicaoFichaId("");
    if (window.history.state?.edicaoFicha) window.history.back();
    else window.history.pushState({ modulo: "editControl" }, "", caminhoPublicado("/"));
  }

  return { edicaoFichaId, abrir, fechar };
}
