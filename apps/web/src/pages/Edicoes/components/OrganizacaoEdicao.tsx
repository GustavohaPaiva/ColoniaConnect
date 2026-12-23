import { useState } from "react";
import {
  isFinanceTeamName,
  participationFunctionLabels,
  rotuloFaixaIdade,
} from "@colonia/shared";
import { Plus, School, Users } from "lucide-react";
import {
  IndicadorSecao,
  SecaoRecolhivel,
} from "@/components/ui/SecaoRecolhivel";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Carregando } from "@/components/ui/Carregando";
import { Vazio } from "@/components/ui/Vazio";
import { Button } from "@/components/ui/button";
import { useRecurso } from "@/hooks/useRecurso";
import { mensagemDeErro } from "@/lib/erros";
import {
  alterarSituacaoEquipe,
  alterarSituacaoTurma,
  atualizarEquipe,
  atualizarTurma,
  criarEquipe,
  criarTurma,
  excluirEquipe,
  excluirTurma,
  obterOrganizacao,
} from "../organizacao.api";
import {
  rotuloMembros,
  rotuloOcupacao,
  rotuloCoordenacao,
  rotuloVoluntarios,
  textoVazioEquipes,
  textoVazioTurmas,
} from "../organizacao.apresentacao";
import type {
  EquipeInativa,
  EquipeOrganizacao,
  MembroOrganizacao,
  TurmaInativa,
  TurmaOrganizacao,
} from "../organizacao.types";
import { useSecoesOrganizacao } from "../hooks/useSecoesOrganizacao";
import { DistribuicaoVoluntarios } from "./DistribuicaoVoluntarios";
import { UsuariosPermissoes } from "./UsuariosPermissoes";
import { MenuAcoes } from "./MenuAcoes";
import { ModalConfirmar, ModalEquipe, ModalTurma } from "./ModalOrganizacao";
import { PainelMembros } from "./PainelMembros";

type Confirmacao =
  | { tipo: "turma"; registro: TurmaOrganizacao }
  | { tipo: "equipe"; registro: EquipeOrganizacao }
  | { tipo: "desativar-turma"; registro: TurmaOrganizacao }
  | { tipo: "desativar-equipe"; registro: EquipeOrganizacao };

function MembrosDistribuidos({
  coordinator,
  roster,
  contagem,
}: {
  coordinator: { fullName: string } | null;
  roster: MembroOrganizacao[];
  contagem: boolean;
}) {
  return (
    <>
      <div className="col-span-2 rounded-xl bg-[#f8fbfe] px-2.5 py-2">
        <dt className="text-[11px] font-semibold text-[#6d8298]">
          Coordenação
        </dt>
        <dd className="mt-0.5 text-sm font-bold text-[#243b56]">
          {rotuloCoordenacao(coordinator?.fullName)}
        </dd>
      </div>
      <div className="col-span-2 rounded-xl bg-[#f8fbfe] px-2.5 py-2">
        <dt className="text-[11px] font-semibold text-[#6d8298]">
          {contagem ? "Voluntários" : "Membros distribuídos"}
        </dt>
        <dd className="mt-0.5 text-sm font-bold text-[#243b56]">
          {contagem
            ? rotuloVoluntarios(roster.length)
            : roster.length === 1
              ? "1 pessoa"
              : roster.length === 0
                ? "Nenhuma pessoa distribuída"
                : `${roster.length} pessoas`}
        </dd>
        {roster.length ? (
          <ul className="mt-1 grid gap-0.5">
            {roster.map((membro) => (
              <li key={membro.volunteerId} className="text-xs text-[#526780]">
                {membro.fullName} ·{" "}
                {participationFunctionLabels[membro.participationFunction]}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </>
  );
}

export function OrganizacaoEdicao({
  edicaoId,
  podeGerir,
  podeAdministrar,
  podeAlterarAcesso,
}: {
  edicaoId: string;
  podeGerir: boolean;
  podeAdministrar: boolean;
  podeAlterarAcesso: boolean;
}) {
  const consulta = useRecurso(() => obterOrganizacao(edicaoId), [edicaoId]);
  const { secoes, alternar } = useSecoesOrganizacao(edicaoId);
  const [versao, setVersao] = useState(0);
  const [turmaModal, setTurmaModal] = useState<
    TurmaOrganizacao | null | undefined
  >(undefined);
  const [equipeModal, setEquipeModal] = useState<
    EquipeOrganizacao | null | undefined
  >(undefined);
  const [confirmacao, setConfirmacao] = useState<Confirmacao | null>(null);
  const [membros, setMembros] = useState<{
    kind: "classroom" | "team";
    id: string;
  } | null>(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const dados = consulta.dados;
  const turmas = dados?.classrooms ?? [];
  const equipes = dados?.teams ?? [];
  const turmasInativas = dados?.inactiveClassrooms ?? [];
  const equipesInativas = dados?.inactiveTeams ?? [];

  function concluir(mensagem: string) {
    setErro("");
    setAviso(mensagem);
    setTurmaModal(undefined);
    setEquipeModal(undefined);
    setConfirmacao(null);
    consulta.recarregar();
    setVersao((valor) => valor + 1);
  }

  async function executarConfirmacao() {
    if (!confirmacao) return;
    if (confirmacao.tipo === "turma") {
      await excluirTurma(edicaoId, confirmacao.registro.id);
      concluir("Turma excluída.");
      return;
    }
    if (confirmacao.tipo === "equipe") {
      await excluirEquipe(edicaoId, confirmacao.registro.id);
      concluir("Equipe excluída.");
      return;
    }
    if (confirmacao.tipo === "desativar-turma") {
      await alterarSituacaoTurma(edicaoId, confirmacao.registro.id, false);
      concluir("Turma desativada.");
      return;
    }
    await alterarSituacaoEquipe(edicaoId, confirmacao.registro.id, false);
    concluir("Equipe desativada.");
  }

  async function reativarTurma(turma: TurmaInativa) {
    try {
      setErro("");
      await alterarSituacaoTurma(edicaoId, turma.id, true);
      concluir("Turma reativada.");
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    }
  }

  async function reativarEquipe(equipe: EquipeInativa) {
    try {
      setErro("");
      await alterarSituacaoEquipe(edicaoId, equipe.id, true);
      concluir("Equipe reativada.");
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    }
  }

  if (!dados && consulta.carregando)
    return <Carregando rotulo="Carregando turmas e equipes…" />;
  if (!dados) return consulta.erro ? <Alerta>{consulta.erro}</Alerta> : null;

  return (
    <div className="grid gap-4">
      {aviso ? <Aviso>{aviso}</Aviso> : null}
      {erro ? <Alerta>{erro}</Alerta> : null}

      <SecaoRecolhivel
        idTitulo="organizacao-titulo"
        titulo="Turmas e equipes"
        aberta={secoes.turmas}
        aoAlternar={() => alternar("turmas")}
      >
        <section aria-labelledby="turmas-organizacao">
          <div className="flex flex-col md:flex-row justify-between">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand">
                <School className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <h3
                  id="turmas-organizacao"
                  className="text-sm font-bold tracking-[-0.2px] text-[#243b56]"
                >
                  Turmas
                </h3>
                <p className="mt-1 text-sm text-[#6d8298]">
                  Faixa etária, ocupação e capacidade de cada turma.
                </p>
              </div>
            </div>
            {podeGerir ? (
              <Button
                type="button"
                className="w-full mt-4 md:mt-0"
                onClick={() => {
                  setErro("");
                  setTurmaModal(null);
                }}
              >
                <Plus aria-hidden />
                Nova turma
              </Button>
            ) : null}
          </div>

          {turmas.length ? (
            <ul className="mt-4 grid items-stretch gap-3 md:grid-cols-2 lg:grid-cols-3">
              {turmas.map((turma) => (
                <li key={turma.id} className="min-w-0">
                  <article className="flex h-full flex-col gap-3 rounded-2xl border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b0a]">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="text-[15px] leading-snug font-bold tracking-[-0.2px] text-[#243b56]">
                          {turma.name}
                        </h4>
                        <p className="mt-1 text-sm text-[#6d8298]">
                          {turma.minAge == null || turma.maxAge == null
                            ? "Faixa etária não informada"
                            : rotuloFaixaIdade(turma.minAge, turma.maxAge)}
                        </p>
                      </div>
                      {podeGerir ? (
                        <MenuAcoes
                          rotulo={turma.name}
                          itens={[
                            {
                              id: "editar",
                              rotulo: "Editar",
                              aoEscolher: () => setTurmaModal(turma),
                            },
                            {
                              id: "desativar",
                              rotulo: "Desativar",
                              aoEscolher: () =>
                                setConfirmacao({
                                  tipo: "desativar-turma",
                                  registro: turma,
                                }),
                            },
                            {
                              id: "excluir",
                              rotulo: "Excluir",
                              perigo: true,
                              aoEscolher: () =>
                                setConfirmacao({
                                  tipo: "turma",
                                  registro: turma,
                                }),
                            },
                          ]}
                        />
                      ) : null}
                    </div>
                    <dl className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-[#f8fbfe] px-2.5 py-2">
                        <dt className="text-[11px] font-semibold text-[#6d8298]">
                          Ocupação
                        </dt>
                        <dd className="mt-0.5 text-sm font-bold text-[#243b56]">
                          {rotuloOcupacao(turma.occupied, turma.capacity)}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-[#f8fbfe] px-2.5 py-2">
                        <dt className="text-[11px] font-semibold text-[#6d8298]">
                          Capacidade
                        </dt>
                        <dd className="mt-0.5 text-sm font-bold text-[#243b56]">
                          {turma.capacity}
                        </dd>
                      </div>
                      <MembrosDistribuidos
                        coordinator={turma.coordinator}
                        roster={turma.roster}
                        contagem
                      />
                    </dl>
                    {podeGerir ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="mt-auto w-full"
                        onClick={() => {
                          setErro("");
                          setMembros({ kind: "classroom", id: turma.id });
                        }}
                      >
                        Gerenciar membros
                      </Button>
                    ) : null}
                  </article>
                </li>
              ))}
            </ul>
          ) : (
            <Vazio>
              {turmas.length === 0 && !podeGerir
                ? "Esta edição ainda não tem turmas."
                : textoVazioTurmas(turmas.length)}
            </Vazio>
          )}
        </section>

        <section className="mt-5" aria-labelledby="equipes-organizacao">
          <div className="flex flex-col md:flex-row justify-between">
            <div className="mb-4 flex items-start gap-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand">
                <Users className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <h3
                  id="equipes-organizacao"
                  className="text-sm font-bold tracking-[-0.2px] text-[#243b56]"
                >
                  Equipes
                </h3>
                <p className="mt-1 text-sm text-[#6d8298]">
                  Nome e quantidade de membros ativos.
                </p>
              </div>
            </div>
            {podeGerir ? (
              <Button
                type="button"
                className="w-full"
                onClick={() => {
                  setErro("");
                  setEquipeModal(null);
                }}
              >
                <Plus aria-hidden />
                Nova equipe
              </Button>
            ) : null}
          </div>
          {equipes.length ? (
            <ul className="mt-4 grid items-stretch gap-3 md:grid-cols-2 lg:grid-cols-3">
              {equipes.map((equipe) => (
                <li key={equipe.id} className="min-w-0">
                  <article className="flex h-full flex-col gap-3 rounded-2xl border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b0a]">
                    <div className="flex items-start justify-between gap-3">
                      <h4 className="text-[15px] leading-snug font-bold tracking-[-0.2px] text-[#243b56]">
                        {equipe.name}
                      </h4>
                      {podeGerir ? (
                        <MenuAcoes
                          rotulo={equipe.name}
                          itens={[
                            {
                              id: "editar",
                              rotulo: "Editar",
                              aoEscolher: () => setEquipeModal(equipe),
                            },
                            {
                              id: "desativar",
                              rotulo: "Desativar",
                              aoEscolher: () =>
                                setConfirmacao({
                                  tipo: "desativar-equipe",
                                  registro: equipe,
                                }),
                            },
                            {
                              id: "excluir",
                              rotulo: "Excluir",
                              perigo: true,
                              aoEscolher: () =>
                                setConfirmacao({
                                  tipo: "equipe",
                                  registro: equipe,
                                }),
                            },
                          ]}
                        />
                      ) : null}
                    </div>
                    <dl className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-[#f8fbfe] px-2.5 py-2">
                        <dt className="text-[11px] font-semibold text-[#6d8298]">
                          Membros
                        </dt>
                        <dd className="mt-0.5 text-sm font-bold text-[#243b56]">
                          {rotuloMembros(equipe.members)}
                        </dd>
                      </div>
                      {isFinanceTeamName(equipe.name) ? (
                        <div className="col-span-2 rounded-xl bg-[#f8fbfe] px-2.5 py-2 text-sm text-[#6d8298]">
                          Módulo do sistema. Não recebe participação.
                        </div>
                      ) : (
                        <MembrosDistribuidos
                          coordinator={equipe.coordinator}
                          roster={equipe.roster}
                          contagem={false}
                        />
                      )}
                    </dl>
                    {podeGerir && !isFinanceTeamName(equipe.name) ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="mt-auto w-full"
                        onClick={() => {
                          setErro("");
                          setMembros({ kind: "team", id: equipe.id });
                        }}
                      >
                        Gerenciar membros
                      </Button>
                    ) : null}
                  </article>
                </li>
              ))}
            </ul>
          ) : (
            <Vazio>
              {equipes.length === 0 && !podeGerir
                ? "Esta edição ainda não tem equipes."
                : textoVazioEquipes(equipes.length)}
            </Vazio>
          )}
        </section>
        {podeGerir && (turmasInativas.length || equipesInativas.length) ? (
          <section className="mt-5" aria-labelledby="inativas-organizacao">
            <h3
              id="inativas-organizacao"
              className="text-sm font-bold tracking-[-0.2px] text-[#243b56]"
            >
              Turmas e equipes inativas
            </h3>
            <p className="mt-1 text-sm text-[#6d8298]">
              Elas saem das listas operacionais e podem ser reativadas.
            </p>
            <ul className="mt-3 grid gap-2">
              {turmasInativas.map((turma) => (
                <li
                  key={turma.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e2e9f1] bg-white px-3 py-2"
                >
                  <span className="text-sm font-semibold text-[#243b56]">
                    {turma.name}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void reativarTurma(turma)}
                  >
                    Reativar
                  </Button>
                </li>
              ))}
              {equipesInativas.map((equipe) => (
                <li
                  key={equipe.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e2e9f1] bg-white px-3 py-2"
                >
                  <span className="text-sm font-semibold text-[#243b56]">
                    {equipe.name}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void reativarEquipe(equipe)}
                  >
                    Reativar
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </SecaoRecolhivel>

      <DistribuicaoVoluntarios
        edicaoId={edicaoId}
        podeGerir={podeGerir}
        versao={versao}
        aberta={secoes.distribuicao}
        aoAlternar={() => alternar("distribuicao")}
        aoMudar={() => {
          consulta.recarregar();
          setVersao((valor) => valor + 1);
        }}
      />

      {podeAdministrar ? (
        <UsuariosPermissoes
          edicaoId={edicaoId}
          podeAlterar={podeAlterarAcesso}
          aberta={secoes.usuarios}
          aoAlternar={() => alternar("usuarios")}
        />
      ) : null}

      {turmaModal !== undefined ? (
        <ModalTurma
          turma={turmaModal}
          aoFechar={() => setTurmaModal(undefined)}
          aoSalvar={async (corpo) => {
            if (turmaModal)
              await atualizarTurma(edicaoId, turmaModal.id, corpo);
            else await criarTurma(edicaoId, corpo);
            concluir(turmaModal ? "Turma atualizada." : "Turma cadastrada.");
          }}
        />
      ) : null}
      {equipeModal !== undefined ? (
        <ModalEquipe
          equipe={equipeModal}
          aoFechar={() => setEquipeModal(undefined)}
          aoSalvar={async (nome) => {
            if (equipeModal)
              await atualizarEquipe(edicaoId, equipeModal.id, nome);
            else await criarEquipe(edicaoId, nome);
            concluir(equipeModal ? "Equipe atualizada." : "Equipe cadastrada.");
          }}
        />
      ) : null}
      {membros ? (
        <PainelMembros
          edicaoId={edicaoId}
          kind={membros.kind}
          destinationId={membros.id}
          aoFechar={() => setMembros(null)}
          aoSalvar={() => {
            setMembros(null);
            concluir("Membros atualizados.");
          }}
        />
      ) : null}
      {confirmacao ? (
        <ModalConfirmar
          titulo={
            confirmacao.tipo === "desativar-turma" ||
            confirmacao.tipo === "desativar-equipe"
              ? `Desativar ${confirmacao.tipo === "desativar-turma" ? "turma" : "equipe"}`
              : `Excluir ${confirmacao.tipo === "turma" ? "turma" : "equipe"}`
          }
          descricao={
            confirmacao.tipo === "desativar-turma" ||
            confirmacao.tipo === "desativar-equipe"
              ? `${confirmacao.registro.name} sai das listas operacionais. O histórico permanece e a reativação continua disponível.`
              : `${confirmacao.registro.name} só pode ser excluída quando não houver matrículas, atribuições, participações ou histórico.`
          }
          confirmar={
            confirmacao.tipo === "desativar-turma" ||
            confirmacao.tipo === "desativar-equipe"
              ? "Desativar"
              : "Excluir"
          }
          perigo={confirmacao.tipo === "turma" || confirmacao.tipo === "equipe"}
          aoFechar={() => setConfirmacao(null)}
          aoConfirmar={executarConfirmacao}
        />
      ) : null}
    </div>
  );
}
