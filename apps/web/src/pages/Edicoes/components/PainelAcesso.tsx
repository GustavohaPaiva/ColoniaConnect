import { useEffect, useMemo, useState } from "react";
import { grantCovers, grantFor, participationFunctionLabels, type AccessLink, type PermissionGrant } from "@colonia/shared";
import { KeyRound } from "lucide-react";
import { MatrizPermissoes } from "@/components/permissoes/MatrizPermissoes";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { Carregando } from "@/components/ui/Carregando";
import { Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { Button } from "@/components/ui/button";
import { useRecurso } from "@/hooks/useRecurso";
import { mensagemDeErro } from "@/lib/erros";
import {
  alterarAtivacaoAcesso,
  criarAcesso,
  obterAcesso,
  preverCopiaPermissoes,
  redefinirSenhaAcesso,
  salvarPermissoesAcesso,
  type AcessoCriado,
  type CopiaPermissaoOmitida,
  type DestinoAcesso,
  type DetalheAcesso,
  type ListaAcesso,
  type PessoaAcesso,
} from "../acesso.api";
import { sugerirUsuario, textoCredenciais, textoParticipacoes } from "../acesso.apresentacao";
import { DialogoEdicao } from "./ModalOrganizacao";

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

function grantsIguais(esquerda: readonly PermissionGrant[], direita: readonly PermissionGrant[]) {
  return JSON.stringify(esquerda) === JSON.stringify(direita);
}

export function PainelAcesso({
  edicaoId,
  dados,
  volunteerId,
  modo,
  podeAlterar,
  aoFechar,
  aoConcluir,
}: {
  edicaoId: string;
  dados: ListaAcesso;
  volunteerId: string;
  modo: "criar" | "gerir";
  podeAlterar: boolean;
  aoFechar: () => void;
  aoConcluir: (mensagem: string) => void;
}) {
  const pessoaLista = dados.people.find((item) => item.volunteerId === volunteerId) ?? null;
  const detalheConsulta = useRecurso(
    () => (modo === "gerir" ? obterAcesso(edicaoId, volunteerId) : Promise.resolve(null)),
    [edicaoId, volunteerId, modo],
  );
  const detalhe = detalheConsulta.dados;
  const pessoa = modo === "gerir" ? detalhe : pessoaLista;
  const usernameInicial = pessoaLista && !pessoaLista.hasAccount ? sugerirUsuario(pessoaLista.fullName) : pessoaLista?.username ?? "";
  const [username, setUsername] = useState(usernameInicial);
  const [ativo, setAtivo] = useState(true);
  const [grants, setGrants] = useState<PermissionGrant[]>([]);
  const [grantsIniciais, setGrantsIniciais] = useState<PermissionGrant[]>([]);
  const [modelo, setModelo] = useState("");
  const [omitidas, setOmitidas] = useState<CopiaPermissaoOmitida[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [criado, setCriado] = useState<AcessoCriado | null>(null);
  const [senha, setSenha] = useState<{ username: string; temporaryPassword: string } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [falhaCopia, setFalhaCopia] = useState(false);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const [pronto, setPronto] = useState(modo === "criar");

  useEffect(() => {
    if (modo !== "gerir" || !detalhe) return;
    const partes = separadas(detalhe);
    const iniciais = detalhe.access?.kind === "COORDINATION" ? detalhe.grants : partes.editaveis;
    setGrants(iniciais);
    setGrantsIniciais(iniciais);
    setPronto(true);
  }, [detalhe, modo]);

  const modelos = useMemo(
    () => dados.people.filter((item) => item.access?.active && item.volunteerId !== volunteerId),
    [dados.people, volunteerId],
  );
  const pendente = modo === "criar"
    ? username !== usernameInicial || grants.length > 0 || !ativo
    : !grantsIguais(grants, grantsIniciais);
  const coordenacao = detalhe?.access?.kind === "COORDINATION";
  const somenteLeitura = !podeAlterar || Boolean(coordenacao);

  function pedirFechar() {
    if (enviando) return;
    if (pendente && !criado) {
      setConfirmarSaida(true);
      return;
    }
    aoFechar();
  }

  async function copiarDeModelo() {
    if (!modelo) return;
    setEnviando(true);
    setErro("");
    try {
      const previa = await preverCopiaPermissoes(edicaoId, { sourceVolunteerId: modelo, targetVolunteerId: volunteerId });
      setGrants(previa.grants);
      setOmitidas(previa.omitted);
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      setEnviando(false);
    }
  }

  async function criar() {
    if (!pessoaLista) return;
    setEnviando(true);
    setErro("");
    try {
      const resultado = await criarAcesso(edicaoId, {
        volunteerId: pessoaLista.volunteerId,
        ...(pessoaLista.hasAccount ? {} : { username: username.trim() }),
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

  async function salvar() {
    setEnviando(true);
    setErro("");
    try {
      await salvarPermissoesAcesso(edicaoId, volunteerId, grants);
      aoConcluir("Permissões atualizadas.");
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      setEnviando(false);
    }
  }

  async function alternarAcesso() {
    if (!detalhe?.access) return;
    setEnviando(true);
    setErro("");
    try {
      const proximo = !detalhe.access.active;
      await alterarAtivacaoAcesso(edicaoId, volunteerId, proximo);
      aoConcluir(proximo ? "Acesso habilitado nesta edição." : "Acesso desabilitado nesta edição. A conta e as outras edições permanecem.");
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

  async function copiarCredenciais(usuario: string, senhaTemporaria: string) {
    try {
      await navigator.clipboard.writeText(textoCredenciais(usuario, senhaTemporaria));
      setCopiado(true);
      setFalhaCopia(false);
    } catch {
      setCopiado(false);
      setFalhaCopia(true);
    }
  }

  const titulo = modo === "criar" ? "Liberar acesso" : `Gerenciar acesso`;
  const descricao = modo === "criar"
    ? "O acesso vale para esta edição. Uma conta já existente é reutilizada sem trocar a senha."
    : "Altere permissões, habilitação e senha sem sair da lista de usuários.";

  return (
    <DialogoEdicao titulo={titulo} descricao={descricao} identificacao="USUÁRIOS" aoFechar={pedirFechar} enviando={enviando} painelAmplo>
      <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
        {modo === "gerir" && !detalhe && detalheConsulta.carregando ? <Carregando rotulo="Carregando o acesso…" /> : null}
        {detalheConsulta.erro ? <Alerta>{detalheConsulta.erro}</Alerta> : null}
        {erro ? <Alerta>{erro}</Alerta> : null}
        {criado ? (
          <div className="grid gap-3">
            <Aviso>{criado.createdAccount ? "Acesso criado. A senha temporária aparece só desta vez e a troca é obrigatória no primeiro acesso." : "A conta existente foi reutilizada. A senha não foi alterada."}</Aviso>
            <dl className="grid gap-2 rounded-2xl bg-white p-3 text-sm">
              <div><dt className="text-xs font-semibold text-[#6d8298]">Usuário</dt><dd className="font-bold text-[#243b56]">{criado.username}</dd></div>
              {criado.temporaryPassword ? <div><dt className="text-xs font-semibold text-[#6d8298]">Senha temporária</dt><dd className="font-mono text-base font-bold text-[#243b56]">{criado.temporaryPassword}</dd></div> : null}
            </dl>
            {criado.temporaryPassword ? <Button type="button" variant="outline" onClick={() => void copiarCredenciais(criado.username, criado.temporaryPassword!)}>{copiado ? "Credenciais copiadas" : "Copiar credenciais"}</Button> : null}
            {falhaCopia ? <p className="text-sm text-feedback-error">Não foi possível copiar. Selecione o texto e copie manualmente.</p> : null}
          </div>
        ) : pessoa && pronto ? (
          <>
            <div className="rounded-2xl bg-white p-3 text-sm text-[#526780]">
              <p className="font-bold text-[#243b56]">{pessoa.fullName}</p>
              <p className="mt-1">{textoParticipacoes(pessoa)}</p>
              <p className="mt-1">{pessoa.hasAccount ? `Conta atual: ${pessoa.username}` : "Esta pessoa ainda não tem conta."}</p>
            </div>
            {modo === "criar" ? (
              <>
                <Campo rotulo="Usuário" descricao={pessoa.hasAccount ? "A conta existente permanece com este usuário." : "Letras minúsculas, números, ponto, hífen ou sublinhado."}>
                  <Entrada value={username} onChange={(evento) => setUsername(evento.target.value)} disabled={pessoa.hasAccount} autoCapitalize="none" autoCorrect="off" />
                </Campo>
                <p className="text-sm text-[#6d8298]">{pessoa.hasAccount ? "A senha atual não será alterada." : "Uma senha temporária segura será gerada e exibida uma única vez."}</p>
                <label className="flex min-h-11 items-center gap-3 text-sm text-[#243b56]">
                  <input type="checkbox" className="size-5 accent-[#1f6feb]" checked={ativo} onChange={(evento) => setAtivo(evento.target.checked)} />
                  Habilitar o acesso a esta edição
                </label>
              </>
            ) : detalhe ? (
              <div className="grid gap-3">
                {coordenacao ? <p className="text-sm text-[#6d8298]">A coordenação geral mantém acesso administrativo completo enquanto a edição estiver aberta. A matriz é somente leitura.</p> : null}
                {podeAlterar && detalhe.access && !coordenacao ? (
                  <Button type="button" variant="outline" className="w-full sm:w-auto" loading={enviando} onClick={() => void alternarAcesso()}>
                    {detalhe.access.active ? "Desabilitar acesso à edição" : "Habilitar acesso à edição"}
                  </Button>
                ) : null}
                {podeAlterar && detalhe.actor.canResetPassword ? (
                  <div className="rounded-2xl bg-[#f8fbfe] p-3">
                    <div className="flex items-start gap-2">
                      <KeyRound className="mt-0.5 size-4 text-brand" aria-hidden />
                      <p className="text-sm text-[#526780]">A redefinição gera uma senha temporária nova para a conta global. Ela passa a valer em todas as edições e encerra as sessões abertas.</p>
                    </div>
                    <Button type="button" variant="outline" className="mt-3 w-full sm:w-auto" loading={enviando} onClick={() => void redefinir()}>Redefinir senha</Button>
                    {senha ? (
                      <div className="mt-3 grid gap-2">
                        <Aviso>Senha temporária de {senha.username}. Ela aparece só desta vez. A troca é obrigatória no próximo acesso e as sessões abertas foram encerradas.</Aviso>
                        <p className="font-mono text-base font-bold text-[#243b56]">{senha.temporaryPassword}</p>
                        <Button type="button" variant="outline" onClick={() => void copiarCredenciais(senha.username, senha.temporaryPassword)}>
                          {copiado ? "Credenciais copiadas" : "Copiar credenciais"}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {detalhe.participations.length ? (
                  <ul className="grid gap-2">
                    {detalhe.participations.map((item) => (
                      <li key={item.id} className="rounded-xl bg-[#f8fbfe] px-3 py-2 text-sm text-[#243b56]">
                        {(item.classroomName ?? item.teamName ?? "Destino")} · {participationFunctionLabels[item.participationFunction]}
                        {item.active ? "" : " · removida"}
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-[#526780]">Sem participação nesta edição. O acesso não depende disso.</p>}
              </div>
            ) : null}
            {!somenteLeitura ? (
              <div className="grid gap-2 rounded-2xl border border-[#e2e9f1] bg-white p-3">
                <h3 className="text-sm font-bold text-[#243b56]">Copiar permissões de outro usuário</h3>
                <p className="text-sm text-[#6d8298]">A matriz é preenchida como rascunho. Credenciais, dados pessoais e privilégios da coordenação geral não são copiados.</p>
                <Campo rotulo="Usuário modelo">
                  <Seletor
                    valor={modelo}
                    aoMudar={setModelo}
                    busca
                    opcoes={[{ valor: "", rotulo: "Escolha um usuário" }, ...modelos.map((item) => ({ valor: item.volunteerId, rotulo: item.username ? `${item.fullName} · ${item.username}` : item.fullName }))]}
                  />
                </Campo>
                <Button type="button" variant="outline" className="w-full sm:w-auto" disabled={!modelo} loading={enviando} onClick={() => void copiarDeModelo()}>
                  Copiar permissões
                </Button>
                {omitidas.length ? (
                  <ul className="grid gap-1 text-sm text-[#8a5a12]">
                    {omitidas.map((item) => (
                      <li key={`${item.permission}-${item.reason}`}>{item.label}: {item.reason}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
            <div>
              <h3 className="text-sm font-bold text-[#243b56]">Permissões</h3>
              <p className="mt-1 text-sm text-[#6d8298]">
                {modo === "criar" ? "O acesso começa sem permissões operacionais. Marque só o que esta pessoa precisa." : "A abrangência própria considera as participações atuais de quem recebe."}
              </p>
              {pendente && modo === "gerir" ? <div className="mt-2"><Aviso>Há alterações de permissão ainda não salvas.</Aviso></div> : null}
              <div className="mt-3">
                <MatrizPermissoes
                  valor={grants}
                  aoMudar={setGrants}
                  teto={modo === "gerir" && detalhe ? detalhe.actor.grants : dados.actor.grants}
                  vinculoAtor={vinculoAtor(modo === "gerir" && detalhe ? detalhe.actor : dados.actor)}
                  vinculoAlvo={vinculoAlvo(pessoa)}
                  turmas={opcoesDestino(modo === "gerir" && detalhe ? detalhe.classrooms : dados.classrooms)}
                  equipes={opcoesDestino(modo === "gerir" && detalhe ? detalhe.teams : dados.teams)}
                  bloqueadas={modo === "gerir" && detalhe ? separadas(detalhe).bloqueadas : []}
                  somenteLeitura={somenteLeitura}
                />
              </div>
            </div>
            {confirmarSaida ? <Alerta>Há alterações não salvas. Feche mesmo assim ou continue editando.</Alerta> : null}
          </>
        ) : null}
      </div>
      <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-[#d7e6f5] bg-white px-4 py-4 sm:flex-row sm:justify-end sm:px-5">
        {confirmarSaida ? (
          <>
            <Button type="button" variant="outline" onClick={() => setConfirmarSaida(false)}>Continuar editando</Button>
            <Button type="button" variant="danger" onClick={aoFechar}>Descartar alterações</Button>
          </>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={pedirFechar} disabled={enviando}>{criado ? "Fechar" : "Cancelar"}</Button>
            {modo === "criar" && pessoaLista && !criado ? <Button type="button" loading={enviando} onClick={() => void criar()}>Liberar acesso</Button> : null}
            {modo === "gerir" && podeAlterar && !coordenacao && pronto ? <Button type="button" loading={enviando} onClick={() => void salvar()}>Salvar alterações</Button> : null}
            {criado ? <Button type="button" onClick={() => aoConcluir("Acesso liberado.")}>Concluir</Button> : null}
          </>
        )}
      </footer>
    </DialogoEdicao>
  );
}
