import { useEffect, useMemo, useState } from "react";
import { ageFitsClassroom, type ViewerEdition } from "@colonia/shared";
import { permite } from "@/lib/permissoes";
import { useRecurso } from "@/hooks/useRecurso";
import { caminhoPublicado } from "@/lib/caminho";
import { ErroApi } from "@/services/api";
import { listarCadastro, listarCriancas, listarTurmasCriancas, obterCrianca } from "../criancas.api";
import { enderecoFicha, identificadorValido, lerEnderecoFicha } from "../criancas.endereco";
import { LIMITE_PAGINA } from "../criancas.rotulos";
import { filtrosIniciais, type CartaoCrianca, type CriancaResumo, type FiltrosCriancas, type SituacaoCartao } from "../criancas.types";

function useDebounce(valor: string, atraso: number) {
  const [estavel, setEstavel] = useState(valor);
  useEffect(() => {
    const id = window.setTimeout(() => setEstavel(valor), atraso);
    return () => window.clearTimeout(id);
  }, [valor, atraso]);
  return estavel;
}

function situacaoDe(valor: string): SituacaoCartao {
  if (valor === "WAITLISTED" || valor === "RESERVED" || valor === "CONFIRMED" || valor === "CANCELLED") return valor;
  return "NONE";
}

function compararTexto(a: string, b: string) {
  return a.localeCompare(b, "pt-BR", { sensitivity: "base" });
}

function filtrarTurma(linhas: CriancaResumo[], busca: string, filtros: FiltrosCriancas, turmas: Array<{ ageGroup: string; minAge: number | null; maxAge: number | null }>) {
  const consulta = busca.trim().replace(/\s+/g, " ").toLowerCase();
  const idadeMinima = filtros.ageMin === "" ? null : Number(filtros.ageMin);
  const idadeMaxima = filtros.ageMax === "" ? null : Number(filtros.ageMax);
  const itens = linhas.filter((linha) => {
    const nome = linha.fullName.toLowerCase().replace(/\s+/g, " ");
    if (consulta && !nome.includes(consulta)) return false;
    if (filtros.status && linha.status !== filtros.status) return false;
    if (idadeMinima != null && linha.age < idadeMinima) return false;
    if (idadeMaxima != null && linha.age > idadeMaxima) return false;
    if (filtros.ageGroup && !turmas.some((turma) => turma.ageGroup === filtros.ageGroup && ageFitsClassroom(linha.age, turma))) return false;
    return true;
  });
  const ordenados = [...itens].sort((a, b) => {
    if (filtros.sort === "name_desc") return compararTexto(b.fullName, a.fullName) || a.childId.localeCompare(b.childId);
    if (filtros.sort === "age_asc") return a.age - b.age || a.childId.localeCompare(b.childId);
    if (filtros.sort === "age_desc") return b.age - a.age || a.childId.localeCompare(b.childId);
    if (filtros.sort === "registered_asc") return a.registeredAt.localeCompare(b.registeredAt) || a.childId.localeCompare(b.childId);
    if (filtros.sort === "registered_desc") return b.registeredAt.localeCompare(a.registeredAt) || a.childId.localeCompare(b.childId);
    return compararTexto(a.fullName, b.fullName) || a.childId.localeCompare(b.childId);
  });
  return ordenados.map((linha): CartaoCrianca => ({
    childId: linha.childId,
    fullName: linha.fullName,
    age: linha.age,
    status: situacaoDe(linha.status),
    classroomName: linha.classroom?.name ?? null,
    participouAntes: false,
  }));
}

export function useCriancas(edicao: ViewerEdition) {
  const coordenacao = permite(edicao, "children:registry");
  const [busca, setBusca] = useState("");
  const buscaEstavel = useDebounce(busca, 300);
  const [filtros, setFiltros] = useState<FiltrosCriancas>(filtrosIniciais);
  const [historico, setHistorico] = useState<Array<string | undefined>>([undefined]);
  const [indice, setIndice] = useState(0);
  const [assinaturaCursor, setAssinaturaCursor] = useState("");
  const [paginaLocal, setPaginaLocal] = useState(0);
  const [aviso, setAviso] = useState("");
  const [selecionada, setSelecionada] = useState(() => lerEnderecoFicha(window.location.pathname, window.location.search).criancaId);
  const [modalAberto, setModalAberto] = useState(false);
  const assinatura = JSON.stringify({ edicao: edicao.id, q: buscaEstavel.trim().replace(/\s+/g, " "), ...filtros });
  const cursor = assinaturaCursor === assinatura ? historico[indice] : undefined;
  const idadeInvalida = filtros.ageMin !== "" && filtros.ageMax !== "" && Number(filtros.ageMin) > Number(filtros.ageMax);
  const consultaRestrita = Boolean(buscaEstavel.trim() || filtros.status || filtros.ageMin || filtros.ageMax || filtros.ageGroup || filtros.classroomId || filtros.history);

  const chaveServidor = coordenacao ? `${assinatura}:${cursor ?? ""}:${idadeInvalida}` : edicao.id;
  const consulta = useRecurso(async () => {
    if (!coordenacao) return { origem: "turma" as const, linhas: await listarCriancas(edicao.id) };
    if (idadeInvalida) throw new ErroApi(400, "A idade mínima não pode ser maior que a máxima.");
    const pagina = await listarCadastro(edicao.id, { q: buscaEstavel.trim().replace(/\s+/g, " "), cursor, ...filtros });
    return { origem: "cadastro" as const, pagina };
  }, [chaveServidor]);

  const turmas = useRecurso(() => listarTurmasCriancas(edicao.id), [edicao.id]);
  const detalhe = useRecurso(() => {
    if (!selecionada) return Promise.resolve(null);
    if (!identificadorValido(selecionada)) return Promise.reject(new ErroApi(404, "Criança não encontrada nesta edição."));
    return obterCrianca(edicao.id, selecionada);
  }, [edicao.id, selecionada]);
  const [totalGeralSalvo, setTotalGeralSalvo] = useState<number | null>(null);
  const precisaTotalGeral = coordenacao && consultaRestrita && totalGeralSalvo == null;
  const totalGeralConsulta = useRecurso(async () => {
    if (!precisaTotalGeral) return totalGeralSalvo;
    const pagina = await listarCadastro(edicao.id, filtrosIniciais);
    return pagina.total;
  }, [edicao.id, coordenacao, precisaTotalGeral]);

  useEffect(() => {
    if (consulta.dados?.origem === "cadastro" && !consultaRestrita) {
      setTotalGeralSalvo(consulta.dados.pagina.total);
    }
  }, [consulta.dados, consultaRestrita]);

  useEffect(() => {
    if (totalGeralConsulta.dados != null) setTotalGeralSalvo(totalGeralConsulta.dados);
  }, [totalGeralConsulta.dados]);

  useEffect(() => {
    setHistorico((atual) => atual.length === 1 && atual[0] === undefined ? atual : [undefined]);
    setIndice((atual) => atual === 0 ? atual : 0);
    setPaginaLocal((atual) => atual === 0 ? atual : 0);
    setAssinaturaCursor((atual) => atual === assinatura ? atual : assinatura);
  }, [assinatura]);

  useEffect(() => {
    const aoNavegar = () => setSelecionada(lerEnderecoFicha(window.location.pathname, window.location.search).criancaId);
    window.addEventListener("popstate", aoNavegar);
    return () => window.removeEventListener("popstate", aoNavegar);
  }, []);

  useEffect(() => {
    if (!cursor || consulta.erro !== "Confira os dados informados.") return;
    setAviso("A página não pôde ser aberta. Voltamos ao início da lista.");
    setHistorico([undefined]);
    setIndice(0);
  }, [consulta.erro, cursor]);

  const cartoesTurma = useMemo(
    () => consulta.dados?.origem === "turma" ? filtrarTurma(consulta.dados.linhas, buscaEstavel, filtros, turmas.dados ?? []) : [],
    [consulta.dados, buscaEstavel, filtros, turmas.dados],
  );

  const itens = consulta.dados?.origem === "cadastro"
    ? consulta.dados.pagina.items.map((item): CartaoCrianca => ({
      childId: item.childId,
      fullName: item.fullName,
      age: item.age,
      status: item.enrollment?.status ?? "NONE",
      classroomName: item.enrollment?.classroom?.name ?? null,
      participouAntes: item.hasPriorConfirmedParticipation,
    }))
    : cartoesTurma.slice(paginaLocal * LIMITE_PAGINA, paginaLocal * LIMITE_PAGINA + LIMITE_PAGINA);
  const total = consulta.dados?.origem === "cadastro" ? consulta.dados.pagina.total : cartoesTurma.length;
  const temProxima = consulta.dados?.origem === "cadastro" ? Boolean(consulta.dados.pagina.nextCursor) : (paginaLocal + 1) * LIMITE_PAGINA < cartoesTurma.length;
  const temAnterior = consulta.dados?.origem === "cadastro" ? indice > 0 && !cursor === false && assinaturaCursor === assinatura : paginaLocal > 0;
  const numeroPagina = (consulta.dados?.origem === "turma" ? paginaLocal : indice) + 1;
  const erroLista = cursor && consulta.erro === "Confira os dados informados." ? "" : consulta.erro;

  function definirFiltro<K extends keyof FiltrosCriancas>(chave: K, valor: FiltrosCriancas[K]) {
    setFiltros((atual) => ({ ...atual, [chave]: valor }));
    setAviso("");
  }

  function limparFiltros() {
    setBusca("");
    setFiltros(filtrosIniciais);
    setAviso("");
  }

  function aoProxima() {
    if (consulta.dados?.origem === "turma") {
      setPaginaLocal((atual) => atual + 1);
      return;
    }
    const proximo = consulta.dados?.origem === "cadastro" ? consulta.dados.pagina.nextCursor : null;
    if (!proximo) return;
    setHistorico((atual) => [...atual.slice(0, indice + 1), proximo]);
    setIndice((atual) => atual + 1);
    setAssinaturaCursor(assinatura);
  }

  function aoAnterior() {
    if (consulta.dados?.origem === "turma") {
      setPaginaLocal((atual) => Math.max(0, atual - 1));
      return;
    }
    setIndice((atual) => Math.max(0, atual - 1));
  }

  return {
    coordenacao,
    busca,
    definirBusca: (valor: string) => { setBusca(valor); setAviso(""); },
    filtros,
    definirFiltro,
    limparFiltros,
    filtrosAtivos: Boolean(busca.trim() || filtros.status || filtros.ageMin || filtros.ageMax || filtros.ageGroup || filtros.classroomId || filtros.history || filtros.sort !== "name_asc"),
    consultaRestrita,
    itens,
    total,
    totalGeral: consulta.dados?.origem === "turma" ? consulta.dados.linhas.length : (consultaRestrita ? (totalGeralSalvo ?? totalGeralConsulta.dados) : (consulta.dados?.origem === "cadastro" ? consulta.dados.pagina.total : totalGeralSalvo)),
    carregando: consulta.carregando,
    erro: erroLista,
    temProxima,
    temAnterior: Boolean(temAnterior),
    numeroPagina,
    inicio: total === 0 ? 0 : (numeroPagina - 1) * LIMITE_PAGINA + 1,
    fim: total === 0 ? 0 : (numeroPagina - 1) * LIMITE_PAGINA + itens.length,
    aoProxima,
    aoAnterior,
    recarregar: () => {
      consulta.recarregar();
      if (consultaRestrita) {
        setTotalGeralSalvo(null);
        totalGeralConsulta.recarregar();
      }
    },
    turmas: turmas.dados ?? [],
    turmasProntas: !turmas.carregando && !turmas.erro,
    aviso,
    definirAviso: setAviso,
    selecionada,
    abrirFicha: (id: string) => {
      setSelecionada(id);
      setModalAberto(false);
      const destino = caminhoPublicado(enderecoFicha(id, edicao.id));
      if (`${window.location.pathname}${window.location.search}` !== destino) {
        window.history.pushState({ modulo: "children", ficha: true }, "", destino);
      }
    },
    fecharFicha: () => {
      setSelecionada("");
      if (window.history.state?.ficha) window.history.back();
      else window.history.pushState({ modulo: "children" }, "", caminhoPublicado("/"));
    },
    detalhe,
    modalAberto,
    abrirModal: () => { setModalAberto(true); setSelecionada(""); },
    fecharModal: () => setModalAberto(false),
  };
}
