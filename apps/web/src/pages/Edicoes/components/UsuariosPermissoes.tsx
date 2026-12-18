import { useEffect, useState } from "react";
import { grantCovers, grantFor, participationFunctionLabels, type AccessLink, type PermissionGrant } from "@colonia/shared";
import { KeyRound, Shield } from "lucide-react";
import { MatrizPermissoes } from "@/components/permissoes/MatrizPermissoes";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { Carregando } from "@/components/ui/Carregando";
import { Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { Vazio } from "@/components/ui/Vazio";
import { Button } from "@/components/ui/button";
import { useRecurso } from "@/hooks/useRecurso";
import { mensagemDeErro } from "@/lib/erros";
import { cn } from "@/lib/utils";
import {
  alterarAtivacaoAcesso, criarAcesso, obterAcesso, obterAcessos, redefinirSenhaAcesso, salvarPermissoesAcesso,
  type AcessoCriado, type DestinoAcesso, type DetalheAcesso, type ListaAcesso, type PessoaAcesso,
} from "../acesso.api";
import {
  filtrarAcessos, filtrosAcessoIniciais, rotuloSituacaoAcesso, situacaoAcesso, sugerirUsuario, textoCredenciais, textoParticipacoes,
  type FiltrosAcesso,
} from "../acesso.apresentacao";
import { MenuAcoes } from "./MenuAcoes";
import { DialogoEdicao } from "./ModalOrganizacao";

function Indicador({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div className="rounded-2xl border border-[#e2e9f1] bg-[#f8fbfe] px-3 py-3">
      <p className="text-[11px] font-semibold text-[#6d8298]">{rotulo}</p>
      <p className="mt-1 text-2xl font-bold tracking-[-0.4px] text-[#243b56]">{valor}</p>
    </div>
  );
}

function Selo({ children, tom }: { children: string; tom: "ativo" | "desabilitado" | "sem-conta" | "sem-acesso" }) {
  const classe = tom === "ativo"
    ? "border-[#c7e6d6] bg-[#f3faf6] text-feedback-success"
    : tom === "desabilitado"
      ? "border-[#f0dfc2] bg-[#fff8ef] text-[#8a5a12]"
      : "border-[#e2e6eb] bg-[#f3f5f7] text-[#66707c]";
  return <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold", classe)}>{children}</span>;
}

function opcoesDestino(destinos: readonly DestinoAcesso[]) {
  return destinos.map((item) => ({ id: item.id, name: item.active ? item.name : `${item.name} (inativa)` }));
}

function vinculoAtor(ator: ListaAcesso["actor"]): AccessLink {
  return {
    classroomId: ator.classroomIds[0] ?? null,
    teamId: ator.teamIds[0] ?? null,
    classroomIds: ator.classroomIds,
    teamIds: ator.teamIds,
  };
}

function vinculoAlvo(pessoa: Pick<PessoaAcesso, "participations">): AccessLink {
  const ativas = pessoa.participations.filter((item) => item.active);
  const classroomIds = [...new Set(ativas.flatMap((item) => item.classroomId ? [item.classroomId] : []))];
  const teamIds = [...new Set(ativas.flatMap((item) => item.teamId ? [item.teamId] : []))];
  return { classroomId: classroomIds[0] ?? null, teamId: teamIds[0] ?? null, classroomIds, teamIds };
}

function separadas(detalhe: DetalheAcesso) {
  const ator = vinculoAtor(detalhe.actor);
  const alvo = vinculoAlvo(detalhe);
  const bloqueadas = detalhe.grants.filter((grant) => {
    const teto = grantFor(detalhe.actor.grants, grant.permission);
    return !teto || !grantCovers(teto, grant, ator, alvo);
  });
  const editaveis = detalhe.grants.filter((grant) => !bloqueadas.some((item) => item.permission === grant.permission));
  return { bloqueadas, editaveis, ator, alvo };
}

export function UsuariosPermissoes({ edicaoId, podeAlterar }: { edicaoId: string; podeAlterar: boolean }) {
  const consulta = useRecurso(() => obterAcessos(edicaoId), [edicaoId]);
  const [filtros, setFiltros] = useState<FiltrosAcesso>(filtrosAcessoIniciais);
  const [criar, setCriar] = useState<string | null>(null);
  const [gerir, setGerir] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const dados = consulta.dados;

  if (gerir && dados) {
    return (
      <GestaoAcesso
        edicaoId={edicaoId}
        volunteerId={gerir}
        podeAlterar={podeAlterar}
        aoVoltar={() => { setGerir(null); consulta.recarregar(); }}
        aoConcluir={(mensagem) => { setAviso(mensagem); setGerir(null); consulta.recarregar(); }}
      />
    );
  }

  if (!dados && consulta.carregando) return <Carregando rotulo="Carregando usuários e permissões…" />;
  if (!dados) return consulta.erro ? <Alerta>{consulta.erro}</Alerta> : null;

  const pessoas = filtrarAcessos(dados.people, filtros);
  const candidatos = dados.people.filter((pessoa) => !pessoa.access);

  return (
    <section className="rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5" aria-labelledby="usuarios-permissoes">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand">
            <Shield className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <h3 id="usuarios-permissoes" className="text-sm font-bold tracking-[-0.2px] text-[#243b56]">Usuários e permissões</h3>
            <p className="mt-1 text-sm text-[#6d8298]">Qualquer pessoa do cadastro pode receber acesso a esta edição, com ou sem participação. A função não libera módulos sozinha.</p>
          </div>
        </div>
        {podeAlterar ? (
          <Button type="button" className="w-full sm:w-auto" onClick={() => { setAviso(""); setCriar(candidatos[0]?.volunteerId ?? ""); }}>
            Criar acesso
          </Button>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador rotulo="Pessoas com acesso ativo" valor={dados.summary.activeAccess} />
        <Indicador rotulo="Pessoas com acesso desabilitado" valor={dados.summary.disabledAccess} />
        <Indicador rotulo="Pessoas sem conta" valor={dados.summary.withoutAccount} />
        <Indicador rotulo="Contas sem acesso nesta edição" valor={dados.summary.withoutEditionAccess} />
      </div>
      <Filtros dados={dados} filtros={filtros} aoFiltrar={(chave, valor) => setFiltros((atual) => ({ ...atual, [chave]: valor }))} aoLimpar={() => setFiltros(filtrosAcessoIniciais)} />
      {aviso ? <div className="mt-4"><Aviso>{aviso}</Aviso></div> : null}
      {consulta.erro ? <div className="mt-4"><Alerta>{consulta.erro}</Alerta></div> : null}
      <Lista pessoas={pessoas} total={dados.people.length} podeAlterar={podeAlterar} aoCriar={setCriar} aoGerir={setGerir} />
      {criar !== null ? (
        <ModalCriarAcesso
          dados={dados}
          volunteerId={criar}
          aoFechar={() => setCriar(null)}
          aoCriar={async (corpo) => {
            const criado = await criarAcesso(edicaoId, corpo);
            consulta.recarregar();
            return criado;
          }}
        />
      ) : null}
    </section>
  );
}

function Filtros({ dados, filtros, aoFiltrar, aoLimpar }: {
  dados: ListaAcesso;
  filtros: FiltrosAcesso;
  aoFiltrar: <K extends keyof FiltrosAcesso>(chave: K, valor: FiltrosAcesso[K]) => void;
  aoLimpar: () => void;
}) {
  const ativos = Boolean(filtros.busca || filtros.acesso || filtros.classroomId || filtros.teamId || filtros.funcao);
  return (
    <div className="mt-4 grid gap-3 rounded-2xl border border-[#e2e9f1] bg-[#f8fbfe] p-3 sm:grid-cols-2 xl:grid-cols-3">
      <Campo rotulo="Nome ou login">
        <Entrada value={filtros.busca} onChange={(evento) => aoFiltrar("busca", evento.target.value)} placeholder="Buscar pessoa" />
      </Campo>
      <Campo rotulo="Acesso">
        <Seletor valor={filtros.acesso} aoMudar={(valor) => aoFiltrar("acesso", valor as FiltrosAcesso["acesso"])} opcoes={[
          { valor: "", rotulo: "Qualquer acesso" },
          { valor: "ativo", rotulo: "Acesso ativo" },
          { valor: "desabilitado", rotulo: "Acesso desabilitado" },
          { valor: "sem-conta", rotulo: "Sem conta" },
          { valor: "sem-acesso", rotulo: "Sem acesso nesta edição" },
        ]} />
      </Campo>
      <Campo rotulo="Turma">
        <Seletor valor={filtros.classroomId} aoMudar={(valor) => aoFiltrar("classroomId", valor)} opcoes={[{ valor: "", rotulo: "Todas as turmas" }, ...dados.classrooms.map((item) => ({ valor: item.id, rotulo: item.active ? item.name : `${item.name} (inativa)` }))]} />
      </Campo>
      <Campo rotulo="Equipe">
        <Seletor valor={filtros.teamId} aoMudar={(valor) => aoFiltrar("teamId", valor)} opcoes={[{ valor: "", rotulo: "Todas as equipes" }, ...dados.teams.map((item) => ({ valor: item.id, rotulo: item.active ? item.name : `${item.name} (inativa)` }))]} />
      </Campo>
      <Campo rotulo="Função">
        <Seletor valor={filtros.funcao} aoMudar={(valor) => aoFiltrar("funcao", valor as FiltrosAcesso["funcao"])} opcoes={[
          { valor: "", rotulo: "Todas as funções" },
          { valor: "COORDINATOR", rotulo: participationFunctionLabels.COORDINATOR },
          { valor: "SUPPORT", rotulo: participationFunctionLabels.SUPPORT },
          { valor: "MONITOR", rotulo: participationFunctionLabels.MONITOR },
          { valor: "VOLUNTEER", rotulo: participationFunctionLabels.VOLUNTEER },
        ]} />
      </Campo>
      {ativos ? <div className="flex items-end"><Button type="button" variant="outline" className="w-full" onClick={aoLimpar}>Limpar filtros</Button></div> : null}
    </div>
  );
}

function Lista({ pessoas, total, podeAlterar, aoCriar, aoGerir }: {
  pessoas: PessoaAcesso[];
  total: number;
  podeAlterar: boolean;
  aoCriar: (volunteerId: string) => void;
  aoGerir: (volunteerId: string) => void;
}) {
  if (total === 0) return <Vazio>O cadastro ainda não tem voluntários.</Vazio>;
  if (pessoas.length === 0) return <Vazio>Nenhuma pessoa encontrada com esses filtros.</Vazio>;
  return (
    <>
      <div className="mt-4 hidden overflow-x-auto md:block">
        <table className="w-full min-w-[46rem] border-separate border-spacing-0 text-left">
          <caption className="sr-only">Usuários e permissões da edição</caption>
          <thead>
            <tr className="text-[11px] font-semibold tracking-[0.04em] text-[#6d8298]">
              <th className="border-b border-[#e2e9f1] px-3 py-2">Nome</th>
              <th className="border-b border-[#e2e9f1] px-3 py-2">Login</th>
              <th className="border-b border-[#e2e9f1] px-3 py-2">Participações na edição</th>
              <th className="border-b border-[#e2e9f1] px-3 py-2">Situação do acesso</th>
              <th className="border-b border-[#e2e9f1] px-3 py-2"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            {pessoas.map((pessoa, indice) => (
              <tr key={pessoa.volunteerId} className={indice % 2 === 0 ? "bg-white" : "bg-[#f8fbfe]"}>
                <td className="border-b border-[#eef3f8] px-3 py-3 text-sm font-semibold text-[#243b56]">{pessoa.fullName}</td>
                <td className="border-b border-[#eef3f8] px-3 py-3 text-sm text-[#526780]">{pessoa.username ?? "—"}</td>
                <td className="border-b border-[#eef3f8] px-3 py-3 text-sm text-[#526780]">{textoParticipacoes(pessoa)}</td>
                <td className="border-b border-[#eef3f8] px-3 py-3"><Selo tom={situacaoAcesso(pessoa)}>{rotuloSituacaoAcesso(pessoa)}</Selo></td>
                <td className="border-b border-[#eef3f8] px-3 py-3 text-right">
                  <Acoes pessoa={pessoa} podeAlterar={podeAlterar} aoCriar={aoCriar} aoGerir={aoGerir} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="mt-4 grid gap-3 md:hidden">
        {pessoas.map((pessoa) => (
          <li key={pessoa.volunteerId} className="rounded-2xl border border-[#e2e9f1] bg-[#f8fbfe] p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#243b56]">{pessoa.fullName}</p>
                <p className="mt-1 text-sm text-[#526780]">{pessoa.username ?? "Sem login"}</p>
              </div>
              <Acoes pessoa={pessoa} podeAlterar={podeAlterar} aoCriar={aoCriar} aoGerir={aoGerir} />
            </div>
            <p className="mt-2 text-sm text-[#526780]">{textoParticipacoes(pessoa)}</p>
            <div className="mt-2"><Selo tom={situacaoAcesso(pessoa)}>{rotuloSituacaoAcesso(pessoa)}</Selo></div>
          </li>
        ))}
      </ul>
    </>
  );
}

function Acoes({ pessoa, podeAlterar, aoCriar, aoGerir }: {
  pessoa: PessoaAcesso;
  podeAlterar: boolean;
  aoCriar: (volunteerId: string) => void;
  aoGerir: (volunteerId: string) => void;
}) {
  if (pessoa.access) return <MenuAcoes rotulo={pessoa.fullName} itens={[{ id: "gerenciar", rotulo: "Gerenciar", aoEscolher: () => aoGerir(pessoa.volunteerId) }]} />;
  if (!podeAlterar) return null;
  return <MenuAcoes rotulo={pessoa.fullName} itens={[{ id: "criar", rotulo: "Criar acesso", aoEscolher: () => aoCriar(pessoa.volunteerId) }]} />;
}

function ModalCriarAcesso({ dados, volunteerId, aoFechar, aoCriar }: {
  dados: ListaAcesso;
  volunteerId: string;
  aoFechar: () => void;
  aoCriar: (corpo: { volunteerId: string; username?: string; active: boolean; grants: PermissionGrant[] }) => Promise<AcessoCriado>;
}) {
  const candidatos = dados.people.filter((pessoa) => !pessoa.access);
  const [escolha, setEscolha] = useState(volunteerId && candidatos.some((pessoa) => pessoa.volunteerId === volunteerId) ? volunteerId : candidatos[0]?.volunteerId ?? "");
  const pessoa = candidatos.find((item) => item.volunteerId === escolha) ?? null;
  const [username, setUsername] = useState(pessoa && !pessoa.hasAccount ? sugerirUsuario(pessoa.fullName) : pessoa?.username ?? "");
  const [ativo, setAtivo] = useState(true);
  const [grants, setGrants] = useState<PermissionGrant[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [criado, setCriado] = useState<AcessoCriado | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [falhaCopia, setFalhaCopia] = useState(false);

  useEffect(() => {
    if (!pessoa || criado) return;
    setUsername(pessoa.hasAccount ? pessoa.username ?? "" : sugerirUsuario(pessoa.fullName));
    setGrants([]);
    setAtivo(true);
    setErro("");
  }, [pessoa, criado]);

  async function confirmar() {
    if (!pessoa) return;
    setEnviando(true);
    setErro("");
    try {
      const resultado = await aoCriar({
        volunteerId: pessoa.volunteerId,
        ...(pessoa.hasAccount ? {} : { username: username.trim() }),
        active: ativo,
        grants,
      });
      setCriado(resultado);
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      setEnviando(false);
    }
  }

  async function copiar() {
    if (!criado?.temporaryPassword) return;
    try {
      await navigator.clipboard.writeText(textoCredenciais(criado.username, criado.temporaryPassword));
      setCopiado(true);
      setFalhaCopia(false);
    } catch {
      setCopiado(false);
      setFalhaCopia(true);
    }
  }

  return (
    <DialogoEdicao titulo="Criar acesso" descricao="O acesso vale para esta edição. Uma conta já existente é reutilizada sem trocar a senha." identificacao="USUÁRIOS" aoFechar={aoFechar} enviando={enviando} ampla>
      <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
        {criado ? (
          <div className="grid gap-3">
            <Aviso>{criado.createdAccount ? "Acesso criado. A senha temporária aparece só desta vez e a troca é obrigatória no primeiro acesso." : "A conta existente foi reutilizada. A senha não foi alterada."}</Aviso>
            <dl className="grid gap-2 rounded-2xl bg-white p-3 text-sm">
              <div><dt className="text-xs font-semibold text-[#6d8298]">Usuário</dt><dd className="font-bold text-[#243b56]">{criado.username}</dd></div>
              {criado.temporaryPassword ? <div><dt className="text-xs font-semibold text-[#6d8298]">Senha temporária</dt><dd className="font-mono text-base font-bold text-[#243b56]">{criado.temporaryPassword}</dd></div> : null}
            </dl>
            {criado.temporaryPassword ? <Button type="button" variant="outline" onClick={() => void copiar()}>{copiado ? "Credenciais copiadas" : "Copiar credenciais"}</Button> : null}
            {falhaCopia ? <p className="text-sm text-feedback-error">Não foi possível copiar. Selecione o texto e copie manualmente.</p> : null}
          </div>
        ) : (
          <>
            {erro ? <Alerta>{erro}</Alerta> : null}
            <Campo rotulo="Pessoa">
              <Seletor valor={escolha} aoMudar={setEscolha} busca opcoes={candidatos.map((item) => ({ valor: item.volunteerId, rotulo: item.fullName }))} />
            </Campo>
            {pessoa ? (
              <div className="rounded-2xl bg-white p-3 text-sm text-[#526780]">
                <p className="font-bold text-[#243b56]">{pessoa.fullName}</p>
                <p className="mt-1">{pessoa.phone ? `Telefone ${pessoa.phone}` : "Sem telefone no cadastro"}</p>
                <p className="mt-1">{textoParticipacoes(pessoa)}</p>
                <p className="mt-1">{pessoa.hasAccount ? `Conta atual: ${pessoa.username}` : "Esta pessoa ainda não tem conta."}</p>
              </div>
            ) : <Vazio>Todas as pessoas do cadastro já têm um acesso nesta edição. Use Gerenciar para alterar.</Vazio>}
            {pessoa ? (
              <>
                <Campo rotulo="Usuário" descricao={pessoa.hasAccount ? "A conta existente permanece com este usuário." : "Letras minúsculas, números, ponto, hífen ou sublinhado."}>
                  <Entrada value={username} onChange={(evento) => setUsername(evento.target.value)} disabled={pessoa.hasAccount} autoCapitalize="none" autoCorrect="off" />
                </Campo>
                <p className="text-sm text-[#6d8298]">{pessoa.hasAccount ? "A senha atual não será alterada." : "Uma senha temporária segura será gerada e exibida uma única vez."}</p>
                <label className="flex min-h-11 items-center gap-3 text-sm text-[#243b56]">
                  <input type="checkbox" className="size-5 accent-[#1f6feb]" checked={ativo} onChange={(evento) => setAtivo(evento.target.checked)} />
                  Habilitar o acesso a esta edição
                </label>
                <div>
                  <h3 className="text-sm font-bold text-[#243b56]">Permissões</h3>
                  <p className="mt-1 text-sm text-[#6d8298]">O acesso começa sem permissões operacionais. Marque só o que esta pessoa precisa.</p>
                  <div className="mt-3">
                    <MatrizPermissoes
                      valor={grants}
                      aoMudar={setGrants}
                      teto={dados.actor.grants}
                      vinculoAtor={vinculoAtor(dados.actor)}
                      vinculoAlvo={vinculoAlvo(pessoa)}
                      turmas={opcoesDestino(dados.classrooms)}
                      equipes={opcoesDestino(dados.teams)}
                    />
                  </div>
                </div>
              </>
            ) : null}
          </>
        )}
      </div>
      <footer className="flex flex-col-reverse gap-2 border-t border-[#d7e6f5] bg-white px-4 py-4 sm:flex-row sm:justify-end sm:px-5">
        <Button type="button" variant="outline" onClick={aoFechar} disabled={enviando}>{criado ? "Fechar" : "Cancelar"}</Button>
        {pessoa && !criado ? <Button type="button" loading={enviando} onClick={() => void confirmar()}>Criar acesso</Button> : null}
      </footer>
    </DialogoEdicao>
  );
}

function GestaoAcesso({ edicaoId, volunteerId, podeAlterar, aoVoltar, aoConcluir }: {
  edicaoId: string;
  volunteerId: string;
  podeAlterar: boolean;
  aoVoltar: () => void;
  aoConcluir: (mensagem: string) => void;
}) {
  const consulta = useRecurso(() => obterAcesso(edicaoId, volunteerId), [edicaoId, volunteerId]);
  const detalhe = consulta.dados;
  const [grants, setGrants] = useState<PermissionGrant[]>([]);
  const [pronto, setPronto] = useState(false);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [senha, setSenha] = useState<{ username: string; temporaryPassword: string } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [falhaCopia, setFalhaCopia] = useState(false);

  useEffect(() => {
    if (!detalhe) return;
    const partes = separadas(detalhe);
    setGrants(detalhe.access?.kind === "COORDINATION" ? detalhe.grants : partes.editaveis);
    setPronto(true);
  }, [detalhe]);

  if (!detalhe && consulta.carregando) return <Carregando rotulo="Carregando o acesso…" />;
  if (!detalhe || !pronto) return consulta.erro ? <Alerta>{consulta.erro}</Alerta> : <Carregando rotulo="Carregando o acesso…" />;

  const partes = separadas(detalhe);
  const somenteLeitura = !podeAlterar || detalhe.access?.kind === "COORDINATION";
  const coordenacao = detalhe.access?.kind === "COORDINATION";

  async function salvar() {
    setEnviando(true);
    setErro("");
    try {
      await salvarPermissoesAcesso(edicaoId, volunteerId, grants ?? []);
      aoConcluir("Permissões atualizadas.");
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      setEnviando(false);
    }
  }

  async function alternarAcesso() {
    setEnviando(true);
    setErro("");
    try {
      const ativo = !detalhe?.access?.active;
      await alterarAtivacaoAcesso(edicaoId, volunteerId, ativo);
      aoConcluir(ativo ? "Acesso habilitado nesta edição." : "Acesso desabilitado nesta edição. A conta e as outras edições permanecem.");
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      setEnviando(false);
    }
  }

  async function redefinir() {
    setEnviando(true);
    setErro("");
    try {
      const resultado = await redefinirSenhaAcesso(edicaoId, volunteerId);
      setSenha({ username: resultado.username, temporaryPassword: resultado.temporaryPassword });
      setCopiado(false);
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5" aria-labelledby="gestao-acesso">
      <button type="button" onClick={aoVoltar} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand">Voltar para usuários</button>
      <h3 id="gestao-acesso" className="mt-2 text-sm font-bold text-[#243b56]">Gerenciar acesso de {detalhe.fullName}</h3>
      {erro ? <div className="mt-3"><Alerta>{erro}</Alerta></div> : null}
      <div className="mt-4 grid gap-4">
        <section className="rounded-2xl border border-[#e2e9f1] p-4">
          <h4 className="text-sm font-bold text-[#243b56]">Informações do usuário</h4>
          <dl className="mt-3 grid gap-2 sm:grid-cols-2">
            <Dado rotulo="Nome" valor={detalhe.fullName} />
            <Dado rotulo="Login" valor={detalhe.username ?? "Sem conta"} />
            <Dado rotulo="Conta" valor={detalhe.hasAccount ? (detalhe.userActive ? "Ativa" : "Desativada") : "Não criada"} />
            <Dado rotulo="Senha" valor={detalhe.mustChangePassword ? "Troca obrigatória no próximo acesso" : "Definida pela pessoa"} />
          </dl>
          <div className="mt-3">
            <Selo tom={situacaoAcesso(detalhe)}>{rotuloSituacaoAcesso(detalhe)}</Selo>
          </div>
          {coordenacao ? <p className="mt-3 text-sm text-[#6d8298]">A coordenação geral mantém acesso administrativo completo enquanto a edição estiver aberta. A matriz é somente leitura.</p> : null}
          {podeAlterar && detalhe.access && !coordenacao ? (
            <div className="mt-3 grid gap-2">
              <p className="text-sm text-[#6d8298]">{detalhe.access.active ? "Desabilitar vale na hora, inclusive numa sessão já aberta. A conta global e as outras edições continuam." : "Habilitar devolve o acesso a esta edição com as permissões já salvas."}</p>
              <Button type="button" variant="outline" className="w-full sm:w-auto" loading={enviando} onClick={() => void alternarAcesso()}>
                {detalhe.access.active ? "Desabilitar acesso à edição" : "Habilitar acesso à edição"}
              </Button>
            </div>
          ) : null}
          {podeAlterar && detalhe.actor.canResetPassword ? (
            <div className="mt-4 rounded-2xl bg-[#f8fbfe] p-3">
              <div className="flex items-start gap-2">
                <KeyRound className="mt-0.5 size-4 text-brand" aria-hidden />
                <p className="text-sm text-[#526780]">A redefinição gera uma senha temporária nova para a conta global. Ela passa a valer em todas as edições e encerra as sessões abertas.</p>
              </div>
              <Button type="button" variant="outline" className="mt-3 w-full sm:w-auto" loading={enviando} onClick={() => void redefinir()}>Redefinir senha</Button>
              {senha ? (
                <div className="mt-3 grid gap-2">
                  <Aviso>Senha temporária de {senha.username}. Ela aparece só desta vez. A troca é obrigatória no próximo acesso e as sessões abertas foram encerradas.</Aviso>
                  <p className="font-mono text-base font-bold text-[#243b56]">{senha.temporaryPassword}</p>
                  <Button type="button" variant="outline" onClick={() => void navigator.clipboard.writeText(textoCredenciais(senha.username, senha.temporaryPassword)).then(() => { setCopiado(true); setFalhaCopia(false); }, () => { setCopiado(false); setFalhaCopia(true); })}>
                    {copiado ? "Credenciais copiadas" : "Copiar credenciais"}
                  </Button>
                  {falhaCopia ? <p className="text-sm text-feedback-error">Não foi possível copiar. Selecione o texto e copie manualmente.</p> : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
        <section className="rounded-2xl border border-[#e2e9f1] p-4">
          <h4 className="text-sm font-bold text-[#243b56]">Participações na edição</h4>
          <p className="mt-1 text-sm text-[#6d8298]">A abrangência própria considera todas as participações ativas. A distribuição continua responsável por incluí-las ou removê-las.</p>
          {detalhe.participations.length === 0 ? <p className="mt-3 text-sm text-[#526780]">Sem participação nesta edição. O acesso não depende disso.</p> : (
            <ul className="mt-3 grid gap-2">
              {detalhe.participations.map((item) => (
                <li key={item.id} className="rounded-xl bg-[#f8fbfe] px-3 py-2 text-sm text-[#243b56]">
                  {(item.classroomName ?? item.teamName ?? "Destino")} · {participationFunctionLabels[item.participationFunction]}
                  {item.active ? "" : " · removida"}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-2xl border border-[#e2e9f1] p-4">
          <h4 className="text-sm font-bold text-[#243b56]">Permissões de acesso</h4>
          <div className="mt-3">
            <MatrizPermissoes
              valor={grants}
              aoMudar={setGrants}
              teto={detalhe.actor.grants}
              vinculoAtor={partes.ator}
              vinculoAlvo={partes.alvo}
              turmas={opcoesDestino(detalhe.classrooms)}
              equipes={opcoesDestino(detalhe.teams)}
              bloqueadas={partes.bloqueadas}
              somenteLeitura={somenteLeitura}
            />
          </div>
          {podeAlterar && !coordenacao ? (
            <Button type="button" className="mt-4 w-full sm:w-auto" loading={enviando} onClick={() => void salvar()}>Salvar permissões</Button>
          ) : null}
        </section>
      </div>
    </section>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-xl bg-[#f8fbfe] px-3 py-2">
      <dt className="text-[11px] font-semibold text-[#6d8298]">{rotulo}</dt>
      <dd className="mt-1 text-sm font-bold text-[#243b56]">{valor}</dd>
    </div>
  );
}
