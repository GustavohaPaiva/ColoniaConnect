import { useEffect, useState } from "react";
import { mensagemDeErro } from "@/lib/erros";

export function useRecurso<T>(carregar: () => Promise<T>, dependencias: unknown[]) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [atualizacao, setAtualizacao] = useState(0);
  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setErro("");
    carregar().then((valor) => { if (ativo) setDados(valor); }).catch((motivo) => { if (ativo) setErro(mensagemDeErro(motivo)); })
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, [...dependencias, atualizacao]);
  return { dados, erro, carregando, recarregar: () => setAtualizacao((valor) => valor + 1) };
}
