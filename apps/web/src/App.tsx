import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { changePasswordSchema, defaultOperationalDay, loginSchema, selectOperationalDay, type Viewer, type ViewerEdition } from "@colonia/shared";
import { LayoutPrincipal } from "@/components/layout/LayoutPrincipal";
import { Aviso } from "@/components/ui/Aviso";
import { caminhoInterno, caminhoPublicado } from "@/lib/caminho";
import { mensagemDeErro } from "@/lib/erros";
import { modulosDaEdicao } from "@/lib/permissoes";
import { lerEnderecoFicha } from "@/pages/Criancas/criancas.endereco";
import { lerEnderecoEdicao } from "@/pages/Edicoes/edicoes.endereco";
import { lerEnderecoTurma } from "@/pages/Inscricoes/inscricoes.endereco";
import { lerEnderecoFicha as lerEnderecoVoluntario } from "@/pages/Voluntarios/voluntarios.endereco";
import { Chamada } from "@/pages/Chamada/Chamada";
import { Cozinha } from "@/pages/Cozinha/Cozinha";
import { Criancas } from "@/pages/Criancas/Criancas";
import { Cronograma } from "@/pages/Cronograma/Cronograma";
import { Edicoes } from "@/pages/Edicoes/Edicoes";
import { SemEdicoes } from "@/pages/Edicoes/components/SemEdicoes";
import { Voluntarios } from "@/pages/Voluntarios/Voluntarios";
import { Financeiro } from "@/pages/Financeiro/Financeiro";
import { Inscricoes } from "@/pages/Inscricoes/Inscricoes";
import { Ocorrencias } from "@/pages/Ocorrencias/Ocorrencias";
import { Acesso, AcessoCarregando } from "@/pages/Acesso/Acesso";
import { Painel } from "@/pages/Painel/Painel";
import { Patrocinadores } from "@/pages/Patrocinadores/Patrocinadores";
import { Relatorios } from "@/pages/Relatorios/Relatorios";
import { Tarefas } from "@/pages/Tarefas/Tarefas";
import { obterSessao, requisitar } from "@/services/api";
import type { NotaInterna } from "@/types/notificacao";
import type { IdModulo, PropriedadesPagina } from "@/types/pagina";

type ContextoEndereco = { modulo: IdModulo; edicaoId: string; profundo: boolean };

function diaOperacional(edicao: ViewerEdition) {
  if (edicao.operatingDays.length > 0) return selectOperationalDay(edicao.operatingDays);
  return defaultOperationalDay(edicao.startDate, edicao.endDate);
}

function alinharDiaOperacional(edicao: ViewerEdition, diaAtual: string, diasAnteriores: readonly string[]) {
  if (edicao.operatingDays.includes(diaAtual)) return diaAtual;
  if (!diaAtual || diasAnteriores.includes(diaAtual)) return diaOperacional(edicao);
  return diaAtual;
}

function contextoDoEndereco(caminho: string, consulta: string): ContextoEndereco {
  const ficha = lerEnderecoFicha(caminho, consulta);
  if (ficha.criancaId) return { modulo: "children", edicaoId: ficha.edicaoId, profundo: true };
  const turma = lerEnderecoTurma(caminho, consulta);
  if (turma.turmaId) return { modulo: "enrollment", edicaoId: turma.edicaoId, profundo: true };
  const voluntario = lerEnderecoVoluntario(caminho, consulta);
  if (voluntario.voluntarioId) return { modulo: "people", edicaoId: voluntario.edicaoId, profundo: true };
  const gestao = lerEnderecoEdicao(caminho, consulta);
  if (gestao.edicaoFichaId) return { modulo: "editControl", edicaoId: gestao.edicaoId || gestao.edicaoFichaId, profundo: true };
  return { modulo: "home", edicaoId: "", profundo: false };
}

function edicaoParaAbrir(edicoes: ViewerEdition[], contexto: ContextoEndereco) {
  if (!contexto.profundo) return edicoes.find((item) => item.id === contexto.edicaoId) ?? edicoes[0];
  const podeVer = (item: ViewerEdition) => modulosDaEdicao(item).includes(contexto.modulo);
  return edicoes.find((item) => item.id === contexto.edicaoId && podeVer(item)) ?? edicoes.find(podeVer) ?? edicoes[0];
}

function mensagemSemAcesso(modulo: IdModulo) {
  if (modulo === "children") return "Você não tem acesso a esta ficha.";
  if (modulo === "enrollment") return "Você não tem acesso a esta turma.";
  if (modulo === "people") return "Você não tem acesso a esta ficha.";
  if (modulo === "editControl") return "Você não tem acesso a esta edição.";
  return "Você não tem acesso a esta página.";
}

const paginas: Record<string, (props: PropriedadesPagina) => ReactNode> = {
  home: Painel, children: Criancas, enrollment: Inscricoes, attendance: Chamada,
  kitchen: Cozinha, occurrences: Ocorrencias, schedule: Cronograma, tasks: Tarefas,
  finance: Financeiro, sponsors: Patrocinadores, people: Voluntarios, reports: Relatorios,
  editControl: Edicoes,
};

export function App() {
  const [usuarioAtual, setUsuarioAtual] = useState<Viewer | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [nomeUsuario, setNomeUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const contextoInicial = contextoDoEndereco(window.location.pathname, window.location.search);
  const [modulo, setModulo] = useState<IdModulo>(contextoInicial.profundo ? contextoInicial.modulo : "home");
  const [edicaoId, setEdicaoId] = useState(contextoInicial.edicaoId);
  const [dia, setDia] = useState("");
  const [menuAberto, setMenuAberto] = useState(false);
  const [recolhida, setRecolhida] = useState(false);
  const [exibirNotas, setExibirNotas] = useState(false);
  const [notas, setNotas] = useState<NotaInterna[]>([]);
  const envioAtual = useRef(false);
  const usuarioRef = useRef(usuarioAtual);
  usuarioRef.current = usuarioAtual;

  function carregarNotas() {
    if (!usuarioRef.current || usuarioRef.current.mustChangePassword) return;
    requisitar<NotaInterna[]>("/notifications").then(setNotas).catch(() => setNotas([]));
  }

  useEffect(() => {
    obterSessao().then((valor) => {
      setUsuarioAtual(valor);
      if (!valor?.editions[0]) return;
      const contexto = contextoDoEndereco(window.location.pathname, window.location.search);
      const preferida = edicaoParaAbrir(valor.editions, contexto);
      if (preferida) escolherEdicao(preferida.id, valor, contexto.profundo ? contexto.modulo : "home");
    }).catch((motivo) => setErro(mensagemDeErro(motivo))).finally(() => setCarregando(false));
  }, []);

  useEffect(() => {
    const aoNavegar = () => {
      const usuario = usuarioRef.current;
      if (!usuario) return;
      const contexto = contextoDoEndereco(window.location.pathname, window.location.search);
      if (!contexto.profundo) return;
      const destino = edicaoParaAbrir(usuario.editions, contexto);
      if (!destino || !modulosDaEdicao(destino).includes(contexto.modulo)) {
        setErro(mensagemSemAcesso(contexto.modulo));
        window.history.replaceState({ modulo: "home" }, "", caminhoPublicado("/"));
        setModulo("home");
        return;
      }
      setEdicaoId(destino.id);
      setModulo(contexto.modulo);
    };
    window.addEventListener("popstate", aoNavegar);
    return () => window.removeEventListener("popstate", aoNavegar);
  }, []);

  function escolherEdicao(id: string, origem = usuarioAtual, moduloPreferido?: IdModulo) {
    const edicaoEscolhida = origem?.editions.find((item) => item.id === id) ?? origem?.editions[0];
    if (!edicaoEscolhida) return;
    setEdicaoId(edicaoEscolhida.id);
    setDia(diaOperacional(edicaoEscolhida));
    const permitidos = modulosDaEdicao(edicaoEscolhida);
    const contexto = contextoDoEndereco(window.location.pathname, window.location.search);
    if (contexto.profundo && !permitidos.includes(contexto.modulo)) {
      setErro(mensagemSemAcesso(contexto.modulo));
      window.history.replaceState({ modulo: "home" }, "", caminhoPublicado("/"));
      setModulo("home");
      return;
    }
    const pedido = moduloPreferido ?? modulo;
    setModulo(permitidos.includes(pedido) ? pedido : "home");
  }

  function escolherModulo(proximo: IdModulo) {
    setModulo(proximo);
    const caminho = caminhoInterno(window.location.pathname);
    const foraDaFicha = proximo !== "children" && caminho.startsWith("/criancas/");
    const foraDaTurma = proximo !== "enrollment" && caminho.startsWith("/turmas/");
    const foraDoVoluntario = proximo !== "people" && caminho.startsWith("/voluntarios/");
    const foraDaEdicao = proximo !== "editControl" && caminho.startsWith("/edicoes/");
    if (foraDaFicha || foraDaTurma || foraDoVoluntario || foraDaEdicao) {
      window.history.pushState({ modulo: proximo }, "", caminhoPublicado("/"));
    }
  }

  function aplicarSessao(valor: Viewer | null) {
    setUsuarioAtual(valor);
    if (!valor || valor.mustChangePassword) return valor;
    const tinha = edicaoIdRef.current;
    if (tinha && valor.editions.some((item) => item.id === tinha)) {
      const atual = valor.editions.find((item) => item.id === tinha);
      if (atual) {
        setDia((atualDia) => alinharDiaOperacional(atual, atualDia, diasAnterioresRef.current));
        diasAnterioresRef.current = atual.operatingDays;
      }
      return valor;
    }
    if (!tinha) return valor;
    if (valor.editions[0]) escolherEdicao(valor.editions[0].id, valor, "home");
    else {
      setEdicaoId("");
      setModulo("home");
      window.history.replaceState({ modulo: "home" }, "", caminhoPublicado("/"));
    }
    return valor;
  }

  async function atualizarUsuario() {
    return aplicarSessao(await obterSessao());
  }

  async function entrar(evento: FormEvent) {
    evento.preventDefault();
    if (envioAtual.current) return;
    setErro(""); setAviso("");
    const analisado = loginSchema.safeParse({ username: nomeUsuario, password: senha });
    if (!analisado.success) { setErro("Confira o usuário e a senha. O usuário usa letras sem acento, números, ponto, hífen ou sublinhado."); return; }
    envioAtual.current = true;
    setOcupado(true);
    try {
      const resposta = await requisitar<undefined>("/auth/login", { method: "POST", body: analisado.data });
      void resposta;
      const valor = await atualizarUsuario();
      setMenuAberto(false);
      if (valor?.editions[0]) {
        const contexto = contextoDoEndereco(window.location.pathname, window.location.search);
        const preferida = edicaoParaAbrir(valor.editions, contexto);
        if (preferida) escolherEdicao(preferida.id, valor, contexto.profundo ? contexto.modulo : "home");
      }
    } catch (motivo) { setErro(mensagemDeErro(motivo)); } finally { envioAtual.current = false; setOcupado(false); }
  }

  async function trocarSenha(evento: FormEvent) {
    evento.preventDefault();
    if (envioAtual.current) return;
    setErro(""); setAviso("");
    const analisado = changePasswordSchema.safeParse({ currentPassword: senhaAtual, newPassword: novaSenha });
    if (!analisado.success) { setErro(analisado.error.issues[0]?.message ?? "Use uma senha diferente, de 15 a 128 caracteres."); return; }
    envioAtual.current = true;
    setOcupado(true);
    try {
      await requisitar("/auth/password", { method: "POST", body: analisado.data });
      setUsuarioAtual(null); setSenhaAtual(""); setNovaSenha(""); setSenha("");
      setAviso("Senha atualizada. Entre novamente. As sessões anteriores foram encerradas.");
    } catch (motivo) { setErro(mensagemDeErro(motivo)); } finally { envioAtual.current = false; setOcupado(false); }
  }

  async function sair() {
    setOcupado(true); setErro("");
    try { await requisitar("/auth/logout", { method: "POST", body: {} }); setMenuAberto(false); setUsuarioAtual(null); }
    catch (motivo) { setErro(mensagemDeErro(motivo)); } finally { setOcupado(false); }
  }

  const edicao = usuarioAtual?.editions.find((item) => item.id === edicaoId) ?? usuarioAtual?.editions[0];
  const modulos = edicao ? modulosDaEdicao(edicao) : usuarioAtual?.generalCoordination ? ["editControl" as IdModulo] : [];
  const moduloRef = useRef(modulo);
  const edicaoIdRef = useRef(edicaoId);
  const diasAnterioresRef = useRef<string[]>([]);
  moduloRef.current = modulo;
  edicaoIdRef.current = edicaoId;
  if (edicao) diasAnterioresRef.current = edicao.operatingDays;

  useEffect(() => {
    const atualizar = () => {
      if (document.visibilityState !== "visible" || !usuarioRef.current || usuarioRef.current.mustChangePassword) return;
      obterSessao().then((valor) => {
        if (!valor) return;
        const tinha = edicaoIdRef.current;
        const ainda = Boolean(tinha) && valor.editions.some((item) => item.id === tinha);
        setUsuarioAtual(valor);
        if (tinha && !ainda) {
          if (valor.editions[0]) escolherEdicao(valor.editions[0].id, valor, "home");
          else {
            setEdicaoId("");
            setModulo("home");
            window.history.replaceState({ modulo: "home" }, "", caminhoPublicado("/"));
          }
          return;
        }
        const atual = valor.editions.find((item) => item.id === tinha) ?? valor.editions[0];
        if (!atual || moduloRef.current === "password") return;
        setDia((atualDia) => alinharDiaOperacional(atual, atualDia, diasAnterioresRef.current));
        diasAnterioresRef.current = atual.operatingDays;
        if (!modulosDaEdicao(atual).includes(moduloRef.current)) {
          window.history.replaceState({ modulo: "home" }, "", caminhoPublicado("/"));
          setModulo("home");
        }
      }).catch(() => undefined);
      carregarNotas();
    };
    document.addEventListener("visibilitychange", atualizar);
    return () => document.removeEventListener("visibilitychange", atualizar);
  }, []);

  useEffect(() => {
    if (!usuarioAtual || usuarioAtual.mustChangePassword) {
      setNotas([]);
      return;
    }
    carregarNotas();
  }, [usuarioAtual?.username, usuarioAtual?.mustChangePassword]);

  if (carregando) return <AcessoCarregando />;
  if (!usuarioAtual || usuarioAtual.mustChangePassword || modulo === "password") {
    const modo = !usuarioAtual ? "login" : usuarioAtual.mustChangePassword ? "obrigatoria" : "voluntaria";
    return <Acesso
      modo={modo}
      nomeUsuario={nomeUsuario}
      senha={senha}
      senhaAtual={senhaAtual}
      novaSenha={novaSenha}
      erro={erro}
      aviso={aviso}
      ocupado={ocupado}
      aoMudarNomeUsuario={setNomeUsuario}
      aoMudarSenha={setSenha}
      aoMudarSenhaAtual={setSenhaAtual}
      aoMudarNovaSenha={setNovaSenha}
      aoEntrar={entrar}
      aoTrocarSenha={trocarSenha}
      aoVoltar={() => setModulo("home")}
    />;
  }

  const Pagina = paginas[modulo] ?? Painel;
  return <LayoutPrincipal
    recolhida={recolhida}
    menuAberto={menuAberto}
    modulo={modulo}
    modulos={modulos}
    nome={usuarioAtual.name}
    anoEdicao={edicao?.year}
    nomeEdicao={edicao?.name}
    papel={edicao?.role}
    somenteLeitura={edicao?.readOnly}
    situacaoEdicao={edicao?.status}
    variasEdicoes={usuarioAtual.editions.length > 1}
    edicoes={usuarioAtual.editions}
    edicaoId={edicao?.id}
    exibirNotas={exibirNotas}
    notas={notas}
    erro={erro}
    aoAlternarRecolhimento={() => setRecolhida((valor) => !valor)}
    aoAbrirMenu={() => setMenuAberto(true)}
    aoFecharMenu={() => setMenuAberto(false)}
    aoEscolherModulo={escolherModulo}
    aoAlternarNotas={() => {
      const abrir = !exibirNotas;
      setExibirNotas(abrir);
      if (abrir) carregarNotas();
    }}
    aoMarcarNota={(id) => { requisitar(`/notifications/${id}/read`, { method: "POST", body: {} }).then(() => setNotas(notas.map((item) => item.id === id ? { ...item, readAt: new Date().toISOString() } : item))); }}
    aoEscolherEdicao={escolherEdicao}
    aoSair={() => { void sair(); }}
  >
    {aviso ? <Aviso>{aviso}</Aviso> : null}
    {edicao ? <Pagina edicao={edicao} dia={dia} definirDia={setDia} edicoes={usuarioAtual.editions} aoEscolherEdicao={escolherEdicao} aoAtualizarSessao={atualizarUsuario} aoAvisar={setAviso} coordenacaoGeral={usuarioAtual.generalCoordination} /> : modulo === "editControl" && usuarioAtual.generalCoordination ? (
      <Edicoes edicao={null} edicoes={usuarioAtual.editions} coordenacaoGeral dia={dia} definirDia={setDia} aoEscolherEdicao={escolherEdicao} aoAtualizarSessao={atualizarUsuario} aoAvisar={setAviso} />
    ) : (
      <SemEdicoes coordenacao={usuarioAtual.generalCoordination} aoAdministrar={() => escolherModulo("editControl")} />
    )}
  </LayoutPrincipal>;
}
