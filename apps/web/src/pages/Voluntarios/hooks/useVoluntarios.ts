import { useEffect, useState } from "react";
import type { ViewerEdition } from "@colonia/shared";
import { permite } from "@/lib/permissoes";
import { useRecurso } from "@/hooks/useRecurso";
import { caminhoPublicado } from "@/lib/caminho";
import { ErroApi } from "@/services/api";
import { listarCadastro, listarEquipes, obterVoluntario } from "../voluntarios.api";
import { enderecoFicha, identificadorValido, lerEnderecoFicha } from "../voluntarios.endereco";
import { LIMITE_PAGINA } from "../voluntarios.rotulos";
import { filtrosIniciais, type FiltrosVoluntarios } from "../voluntarios.types";

function useDebounce(valor: string, atraso: number) {
  const [estavel, setEstavel] = useState(valor);
  useEffect(() => {
    const id = window.setTimeout(() => setEstavel(valor), atraso);
    return () => window.clearTimeout(id);
  }, [valor, atraso]);
  return estavel;
}

export function useVoluntarios(edicao: ViewerEdition) {
  const coordenacao = permite(edicao, "volunteers:read");
  const [busca, setBusca] = useState("");
  const buscaEstavel = useDebounce(busca, 300);
  const [filtros, setFiltros] = useState<FiltrosVoluntarios>(filtrosIniciais);
  const [historico, setHistorico] = useState<Array<string | undefined>>([undefined]);
  const [indice, setIndice] = useState(0);
  const [assinaturaCursor, setAssinaturaCursor] = useState("");
  const [aviso, setAviso] = useState("");
  const [selecionado, setSelecionado] = useState(() => lerEnderecoFicha(window.location.pathname, window.location.search).voluntarioId);
  const [modalAberto, setModalAberto] = useState(false);
  const assinatura = JSON.stringify({ edicao: edicao.id, q: buscaEstavel.trim().replace(/\s+/g, " "), ...filtros });
  const cursor = assinaturaCursor === assinatura ? historico[indice] : undefined;
  const consultaRestrita = Boolean(buscaEstavel.trim() || filtros.role || filtros.teamId || filtros.status || filtros.history);

  const consulta = useRecurso(async () => {
    if (!coordenacao) throw new ErroApi(403, "Acesso indisponível.");
    return listarCadastro({ editionId: edicao.id, q: buscaEstavel.trim().replace(/\s+/g, " "), cursor, ...filtros });
  }, [`${assinatura}:${cursor ?? ""}`, coordenacao]);
  const equipes = useRecurso(() => coordenacao ? listarEquipes(edicao.id) : Promise.resolve([]), [edicao.id, coordenacao]);
  const detalhe = useRecurso(() => {
    if (!selecionado) return Promise.resolve(null);
    if (!identificadorValido(selecionado)) return Promise.reject(new ErroApi(404, "Voluntário não encontrado."));
    return obterVoluntario(selecionado);
  }, [selecionado]);
  const [totalGeralSalvo, setTotalGeralSalvo] = useState<number | null>(null);
  const precisaTotalGeral = coordenacao && consultaRestrita && totalGeralSalvo == null;
  const totalGeralConsulta = useRecurso(async () => {
    if (!precisaTotalGeral) return totalGeralSalvo;
    const pagina = await listarCadastro({ editionId: edicao.id, ...filtrosIniciais });
    return pagina.total;
  }, [edicao.id, coordenacao, precisaTotalGeral]);

  useEffect(() => {
    if (consulta.dados && !consultaRestrita) setTotalGeralSalvo(consulta.dados.total);
  }, [consulta.dados, consultaRestrita]);

  useEffect(() => {
    if (totalGeralConsulta.dados != null) setTotalGeralSalvo(totalGeralConsulta.dados);
  }, [totalGeralConsulta.dados]);

  useEffect(() => {
    setHistorico((atual) => atual.length === 1 && atual[0] === undefined ? atual : [undefined]);
    setIndice((atual) => atual === 0 ? atual : 0);
    setAssinaturaCursor((atual) => atual === assinatura ? atual : assinatura);
  }, [assinatura]);

  useEffect(() => {
    const aoNavegar = () => setSelecionado(lerEnderecoFicha(window.location.pathname, window.location.search).voluntarioId);
    window.addEventListener("popstate", aoNavegar);
    return () => window.removeEventListener("popstate", aoNavegar);
  }, []);

  useEffect(() => {
    if (!cursor || consulta.erro !== "Confira os dados informados.") return;
    setAviso("A página não pôde ser aberta. Voltamos ao início da lista.");
    setHistorico([undefined]);
    setIndice(0);
  }, [consulta.erro, cursor]);

  const itens = consulta.dados?.items ?? [];
  const total = consulta.dados?.total ?? 0;
  const numeroPagina = indice + 1;

  function definirFiltro<K extends keyof FiltrosVoluntarios>(chave: K, valor: FiltrosVoluntarios[K]) {
    setFiltros((atual) => ({ ...atual, [chave]: valor }));
    setAviso("");
  }

  function limparFiltros() {
    setBusca("");
    setFiltros(filtrosIniciais);
    setAviso("");
  }

  function aoProxima() {
    const proximo = consulta.dados?.nextCursor;
    if (!proximo) return;
    setHistorico((atual) => [...atual.slice(0, indice + 1), proximo]);
    setIndice((atual) => atual + 1);
    setAssinaturaCursor(assinatura);
  }

  function abrirFicha(id: string) {
    setSelecionado(id);
    setModalAberto(false);
    const destino = caminhoPublicado(enderecoFicha(id, edicao.id));
    if (`${window.location.pathname}${window.location.search}` !== destino) {
      window.history.pushState({ modulo: "people", ficha: true }, "", destino);
    }
  }

  return {
    coordenacao,
    busca,
    definirBusca: (valor: string) => { setBusca(valor); setAviso(""); },
    filtros,
    definirFiltro,
    limparFiltros,
    filtrosAtivos: Boolean(busca.trim() || filtros.role || filtros.teamId || filtros.status || filtros.history || filtros.sort !== "name_asc"),
    consultaRestrita,
    itens,
    total,
    totalGeral: consultaRestrita ? (totalGeralSalvo ?? totalGeralConsulta.dados) : (consulta.dados?.total ?? totalGeralSalvo),
    carregando: consulta.carregando,
    erro: cursor && consulta.erro === "Confira os dados informados." ? "" : consulta.erro,
    temProxima: Boolean(consulta.dados?.nextCursor),
    temAnterior: indice > 0 && assinaturaCursor === assinatura,
    inicio: total === 0 ? 0 : (numeroPagina - 1) * LIMITE_PAGINA + 1,
    fim: total === 0 ? 0 : (numeroPagina - 1) * LIMITE_PAGINA + itens.length,
    aoProxima,
    aoAnterior: () => setIndice((atual) => Math.max(0, atual - 1)),
    recarregar: () => {
      consulta.recarregar();
      if (consultaRestrita) {
        setTotalGeralSalvo(null);
        totalGeralConsulta.recarregar();
      }
    },
    equipes: equipes.dados ?? [],
    aviso,
    definirAviso: setAviso,
    selecionado,
    abrirFicha,
    fecharFicha: () => {
      setSelecionado("");
      if (window.history.state?.ficha) window.history.back();
      else window.history.pushState({ modulo: "people" }, "", caminhoPublicado("/"));
    },
    detalhe,
    modalAberto,
    abrirModal: () => { setModalAberto(true); setSelecionado(""); },
    fecharModal: () => setModalAberto(false),
  };
}
