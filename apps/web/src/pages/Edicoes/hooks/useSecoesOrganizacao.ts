import { useEffect, useState } from "react";
import {
  chaveSecoesOrganizacao,
  estadoInicialSecoes,
  lerEstadoSecoes,
  type EstadoSecoesOrganizacao,
  type SecaoOrganizacao,
} from "../organizacao.secoes";

function telaMobile() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 767px)").matches;
}

export function useSecoesOrganizacao(edicaoId: string) {
  const [secoes, setSecoes] = useState<EstadoSecoesOrganizacao>(() => {
    if (typeof window === "undefined") return estadoInicialSecoes(false);
    return lerEstadoSecoes(sessionStorage.getItem(chaveSecoesOrganizacao(edicaoId)), telaMobile());
  });

  useEffect(() => {
    setSecoes(lerEstadoSecoes(sessionStorage.getItem(chaveSecoesOrganizacao(edicaoId)), telaMobile()));
  }, [edicaoId]);

  function alternar(secao: SecaoOrganizacao) {
    setSecoes((atual) => {
      const proximo = { ...atual, [secao]: !atual[secao] };
      sessionStorage.setItem(chaveSecoesOrganizacao(edicaoId), JSON.stringify(proximo));
      return proximo;
    });
  }

  return { secoes, alternar };
}
