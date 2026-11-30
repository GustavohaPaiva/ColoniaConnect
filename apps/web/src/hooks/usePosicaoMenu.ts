import { useCallback, useEffect, useState, type CSSProperties, type RefObject } from "react";

const FOLGA = 8;
const LARGURA_MAXIMA = 28 * 16;

export function usePosicaoMenu(
  aberto: boolean,
  gatilho: RefObject<HTMLElement | null>,
  alturaMaxima = 320,
  larguraPreferida?: number,
) {
  const [estilo, setEstilo] = useState<CSSProperties | null>(null);

  const atualizar = useCallback(() => {
    const elemento = gatilho.current;
    if (!elemento) return;
    const retangulo = elemento.getBoundingClientRect();
    const espacoAbaixo = window.innerHeight - retangulo.bottom - FOLGA;
    const espacoAcima = retangulo.top - FOLGA;
    const abrirParaCima = espacoAbaixo < alturaMaxima && espacoAcima > espacoAbaixo;
    const limite = Math.min(window.innerWidth - FOLGA * 2, LARGURA_MAXIMA);
    const largura = Math.min(Math.max(retangulo.width, larguraPreferida ?? retangulo.width), limite);
    let esquerda = retangulo.left;
    if (esquerda + largura > window.innerWidth - FOLGA) esquerda = window.innerWidth - FOLGA - largura;
    esquerda = Math.max(FOLGA, esquerda);
    setEstilo({
      position: "fixed",
      left: esquerda,
      width: largura,
      maxWidth: limite,
      top: abrirParaCima ? undefined : retangulo.bottom + 4,
      bottom: abrirParaCima ? window.innerHeight - retangulo.top + 4 : undefined,
      zIndex: 80,
    });
  }, [alturaMaxima, gatilho, larguraPreferida]);

  useEffect(() => {
    if (!aberto) return;
    atualizar();
    const reposicionar = () => atualizar();
    window.addEventListener("scroll", reposicionar, true);
    window.addEventListener("resize", reposicionar);
    return () => {
      window.removeEventListener("scroll", reposicionar, true);
      window.removeEventListener("resize", reposicionar);
    };
  }, [aberto, atualizar]);

  return aberto ? estilo : null;
}
