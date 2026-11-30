import { useEffect, useState } from "react";
import { caminhoPublicado } from "@/lib/caminho";
import { enderecoTurma, lerEnderecoTurma } from "../inscricoes.endereco";

export function useEnderecoTurma(edicaoId: string) {
  const [turmaId, setTurmaId] = useState(() => lerEnderecoTurma(window.location.pathname, window.location.search).turmaId);

  useEffect(() => {
    const aoNavegar = () => setTurmaId(lerEnderecoTurma(window.location.pathname, window.location.search).turmaId);
    window.addEventListener("popstate", aoNavegar);
    return () => window.removeEventListener("popstate", aoNavegar);
  }, []);

  useEffect(() => {
    if (!turmaId) return;
    const atual = lerEnderecoTurma(window.location.pathname, window.location.search);
    if (atual.turmaId !== turmaId) return;
    const destino = caminhoPublicado(enderecoTurma(turmaId, edicaoId));
    if (`${window.location.pathname}${window.location.search}` !== destino) {
      window.history.replaceState(window.history.state ?? { modulo: "enrollment" }, "", destino);
    }
  }, [edicaoId, turmaId]);

  function abrir(id: string) {
    setTurmaId(id);
    const destino = caminhoPublicado(enderecoTurma(id, edicaoId));
    if (`${window.location.pathname}${window.location.search}` !== destino) {
      window.history.pushState({ modulo: "enrollment", turma: true }, "", destino);
    }
  }

  function fechar() {
    setTurmaId("");
    if (window.history.state?.turma) window.history.back();
    else window.history.pushState({ modulo: "enrollment" }, "", caminhoPublicado("/"));
  }

  return { turmaId, abrir, fechar };
}
