import { useState } from "react";
import { isFinanceTeamName, participationFunctionLabels, rotuloFaixaIdade } from "@colonia/shared";
import { Plus, School, Users } from "lucide-react";
import { CartaoApresentacao } from "@/components/ui/CartaoApresentacao";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Carregando } from "@/components/ui/Carregando";
import { Vazio } from "@/components/ui/Vazio";
import { Button } from "@/components/ui/button";
import { useRecurso } from "@/hooks/useRecurso";
import { mensagemDeErro } from "@/lib/erros";
import { cn } from "@/lib/utils";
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
  filtrarPorSituacao,
  filtrosSituacao,
  rotuloMembros,
  rotuloOcupacao,
  rotuloCoordenacao,
  rotuloVoluntarios,
  textoVazioEquipes,
  textoVazioTurmas,
  type FiltroSituacao,
} from "../organizacao.apresentacao";
import type { EquipeOrganizacao, MembroOrganizacao, TurmaOrganizacao } from "../organizacao.types";
import { DistribuicaoVoluntarios } from "./DistribuicaoVoluntarios";
import { UsuariosPermissoes } from "./UsuariosPermissoes";
import { MenuAcoes } from "./MenuAcoes";
import { ModalConfirmar, ModalEquipe, ModalTurma } from "./ModalOrganizacao";

type Confirmacao =
  | { tipo: "turma"; acao: "desativar" | "excluir"; registro: TurmaOrganizacao }
  | { tipo: "equipe"; acao: "desativar" | "excluir"; registro: EquipeOrganizacao };

const tomAtivo = "border-[#c7e6d6] bg-[#f3faf6] text-feedback-success";
const tomInativo = "border-[#e2e6eb] bg-[#f3f5f7] text-[#66707c]";

function Situacao({ active }: { active: boolean }) {
  return (
    <span className={cn("inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold", active ? tomAtivo : tomInativo)}>
      {active ? "Ativa" : "Inativa"}
    </span>
  );
}

function MembrosDistribuidos({ coordinator, roster, contagem }: { coordinator: { fullName: string } | null; roster: MembroOrganizacao[]; contagem: boolean }) {
  return (
    <>
      <div className="col-span-2 rounded-xl bg-[#f8fbfe] px-2.5 py-2">
        <dt className="text-[11px] font-semibold text-[#6d8298]">Coordenação</dt>
        <dd className="mt-0.5 text-sm font-bold text-[#243b56]">{rotuloCoordenacao(coordinator?.fullName)}</dd>
      </div>
      <div className="col-span-2 rounded-xl bg-[#f8fbfe] px-2.5 py-2">
        <dt className="text-[11px] font-semibold text-[#6d8298]">{contagem ? "Voluntários" : "Membros distribuídos"}</dt>
        <dd className="mt-0.5 text-sm font-bold text-[#243b56]">{contagem ? rotuloVoluntarios(roster.length) : roster.length === 1 ? "1 pessoa" : roster.length === 0 ? "Nenhuma pessoa distribuída" : `${roster.length} pessoas`}</dd>
        {roster.length ? (
          <ul className="mt-1 grid gap-0.5">
            {roster.map((membro) => (
              <li key={membro.volunteerId} className="text-xs text-[#526780]">{membro.fullName} · {participationFunctionLabels[membro.participationFunction]}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </>
  );
}

export function OrganizacaoEdicao({ edicaoId, podeGerir, podeAdministrar, podeAlterarAcesso }: {
  edicaoId: string;
  podeGerir: boolean;
  podeAdministrar: boolean;
  podeAlterarAcesso: boolean;
}) {
  const consulta = useRecurso(() => obterOrganizacao(edicaoId), [edicaoId]);
  const [versao, setVersao] = useState(0);
  const [filtro, setFiltro] = useState<FiltroSituacao>("ativas");
  const [turmaModal, setTurmaModal] = useState<TurmaOrganizacao | null | undefined>(undefined);
  const [equipeModal, setEquipeModal] = useState<EquipeOrganizacao | null | undefined>(undefined);
  const [confirmacao, setConfirmacao] = useState<Confirmacao | null>(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const dados = consulta.dados;
  const turmas = dados?.classrooms ?? [];
  const equipes = dados?.teams ?? [];
  const turmasVisiveis = filtrarPorSituacao(turmas, filtro);
  const equipesVisiveis = filtrarPorSituacao(equipes, filtro);
  const turmasAtivas = turmas.filter((turma) => turma.active).length;
  const equipesAtivas = equipes.filter((equipe) => equipe.active).length;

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
    if (confirmacao.tipo === "turma" && confirmacao.acao === "excluir") {
      await excluirTurma(edicaoId, confirmacao.registro.id);
      concluir("Turma excluída.");
      return;
    }
    if (confirmacao.tipo === "turma") {
      await alterarSituacaoTurma(edicaoId, confirmacao.registro.id, false);
      concluir("Turma desativada. O histórico permanece consultável.");
      return;
    }
    if (confirmacao.acao === "excluir") {
      await excluirEquipe(edicaoId, confirmacao.registro.id);
      concluir("Equipe excluída.");
      return;
    }
    await alterarSituacaoEquipe(edicaoId, confirmacao.registro.id, false);
    concluir("Equipe desativada. O histórico permanece consultável.");
  }

  async function reativar(tipo: "turma" | "equipe", id: string) {
    setErro("");
    setAviso("");
    try {
      if (tipo === "turma") await alterarSituacaoTurma(edicaoId, id, true);
      else await alterarSituacaoEquipe(edicaoId, id, true);
      concluir(tipo === "turma" ? "Turma reativada." : "Equipe reativada.");
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    }
  }

  if (!dados && consulta.carregando) return <Carregando rotulo="Carregando turmas e equipes…" />;
  if (!dados) return consulta.erro ? <Alerta>{consulta.erro}</Alerta> : null;

  return (
    <div className="grid gap-4">
      <CartaoApresentacao
        idTitulo="organizacao-titulo"
        identificacao="ORGANIZAÇÃO DA EDIÇÃO"
        titulo="Turmas e equipes"
        descricao="Cadastre as turmas e as equipes desta edição. Matrículas e novas atribuições usam somente os registros ativos."
        numero={String(turmasAtivas)}
        legenda={turmasAtivas === 1 ? "Turma ativa" : "Turmas ativas"}
        secundaria={equipesAtivas === 1 ? "1 equipe ativa" : `${equipesAtivas} equipes ativas`}
        icone={School}
      />
      <div role="group" aria-label="Filtrar por situação" className="flex flex-wrap gap-2">
        {filtrosSituacao.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={filtro === item.id}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm font-semibold focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none",
              filtro === item.id ? "border-brand bg-[#eaf3fc] text-brand-dark" : "border-[#e2e9f1] bg-white text-[#526780]",
            )}
            onClick={() => setFiltro(item.id)}
          >
            {item.rotulo}
          </button>
        ))}
      </div>
      {aviso ? <Aviso>{aviso}</Aviso> : null}
      {erro ? <Alerta>{erro}</Alerta> : null}

      <section className="rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5" aria-labelledby="turmas-organizacao">
        <div className="mb-4 flex items-start gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand">
            <School className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <h3 id="turmas-organizacao" className="text-sm font-bold tracking-[-0.2px] text-[#243b56]">Turmas</h3>
            <p className="mt-1 text-sm text-[#6d8298]">Faixa etária, ocupação e capacidade de cada turma.</p>
          </div>
        </div>
        {podeGerir ? (
          <Button type="button" className="w-full sm:w-auto" onClick={() => { setErro(""); setTurmaModal(null); }}>
            <Plus aria-hidden />
            Nova turma
          </Button>
        ) : null}
        {turmasVisiveis.length ? (
          <ul className="mt-4 grid items-stretch gap-3 md:grid-cols-2">
            {turmasVisiveis.map((turma) => (
              <li key={turma.id} className="min-w-0">
                <article className="flex h-full flex-col gap-3 rounded-2xl border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b0a]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-[15px] leading-snug font-bold tracking-[-0.2px] text-[#243b56]">{turma.name}</h4>
                      <p className="mt-1 text-sm text-[#6d8298]">
                        {turma.minAge == null || turma.maxAge == null ? "Faixa etária não informada" : rotuloFaixaIdade(turma.minAge, turma.maxAge)}
                      </p>
                    </div>
                    {podeGerir ? (
                      <MenuAcoes
                        rotulo={turma.name}
                        itens={[
                          { id: "editar", rotulo: "Editar", aoEscolher: () => setTurmaModal(turma) },
                          turma.active
                            ? { id: "desativar", rotulo: "Desativar", aoEscolher: () => setConfirmacao({ tipo: "turma", acao: "desativar", registro: turma }) }
                            : { id: "reativar", rotulo: "Reativar", aoEscolher: () => void reativar("turma", turma.id) },
                          { id: "excluir", rotulo: "Excluir", perigo: true, aoEscolher: () => setConfirmacao({ tipo: "turma", acao: "excluir", registro: turma }) },
                        ]}
                      />
                    ) : null}
                  </div>
                  <dl className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-[#f8fbfe] px-2.5 py-2">
                      <dt className="text-[11px] font-semibold text-[#6d8298]">Ocupação</dt>
                      <dd className="mt-0.5 text-sm font-bold text-[#243b56]">{rotuloOcupacao(turma.occupied, turma.capacity)}</dd>
                    </div>
                    <div className="rounded-xl bg-[#f8fbfe] px-2.5 py-2">
                      <dt className="text-[11px] font-semibold text-[#6d8298]">Situação</dt>
                      <dd className="mt-1"><Situacao active={turma.active} /></dd>
                    </div>
                    <MembrosDistribuidos coordinator={turma.coordinator} roster={turma.roster} contagem />
                  </dl>
                </article>
              </li>
            ))}
          </ul>
        ) : <Vazio>{turmas.length === 0 && !podeGerir ? "Esta edição ainda não tem turmas." : textoVazioTurmas(turmas.length, filtro)}</Vazio>}
      </section>

      <section className="rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5" aria-labelledby="equipes-organizacao">
        <div className="mb-4 flex items-start gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand">
            <Users className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <h3 id="equipes-organizacao" className="text-sm font-bold tracking-[-0.2px] text-[#243b56]">Equipes</h3>
            <p className="mt-1 text-sm text-[#6d8298]">Nome e quantidade de membros ativos.</p>
          </div>
        </div>
        {podeGerir ? (
          <Button type="button" className="w-full sm:w-auto" onClick={() => { setErro(""); setEquipeModal(null); }}>
            <Plus aria-hidden />
            Nova equipe
          </Button>
        ) : null}
        {equipesVisiveis.length ? (
          <ul className="mt-4 grid items-stretch gap-3 md:grid-cols-2">
            {equipesVisiveis.map((equipe) => (
              <li key={equipe.id} className="min-w-0">
                <article className="flex h-full flex-col gap-3 rounded-2xl border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b0a]">
                  <div className="flex items-start justify-between gap-3">
                    <h4 className="text-[15px] leading-snug font-bold tracking-[-0.2px] text-[#243b56]">{equipe.name}</h4>
                    {podeGerir ? (
                      <MenuAcoes
                        rotulo={equipe.name}
                        itens={[
                          { id: "editar", rotulo: "Editar", aoEscolher: () => setEquipeModal(equipe) },
                          equipe.active
                            ? { id: "desativar", rotulo: "Desativar", aoEscolher: () => setConfirmacao({ tipo: "equipe", acao: "desativar", registro: equipe }) }
                            : { id: "reativar", rotulo: "Reativar", aoEscolher: () => void reativar("equipe", equipe.id) },
                          { id: "excluir", rotulo: "Excluir", perigo: true, aoEscolher: () => setConfirmacao({ tipo: "equipe", acao: "excluir", registro: equipe }) },
                        ]}
                      />
                    ) : null}
                  </div>
                  <dl className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-[#f8fbfe] px-2.5 py-2">
                      <dt className="text-[11px] font-semibold text-[#6d8298]">Membros</dt>
                      <dd className="mt-0.5 text-sm font-bold text-[#243b56]">{rotuloMembros(equipe.members)}</dd>
                    </div>
                    <div className="rounded-xl bg-[#f8fbfe] px-2.5 py-2">
                      <dt className="text-[11px] font-semibold text-[#6d8298]">Situação</dt>
                      <dd className="mt-1"><Situacao active={equipe.active} /></dd>
                    </div>
                    {isFinanceTeamName(equipe.name) ? (
                      <div className="col-span-2 rounded-xl bg-[#f8fbfe] px-2.5 py-2 text-sm text-[#6d8298]">Módulo do sistema. Não recebe participação.</div>
                    ) : (
                      <MembrosDistribuidos coordinator={equipe.coordinator} roster={equipe.roster} contagem={false} />
                    )}
                  </dl>
                </article>
              </li>
            ))}
          </ul>
        ) : <Vazio>{equipes.length === 0 && !podeGerir ? "Esta edição ainda não tem equipes." : textoVazioEquipes(equipes.length, filtro)}</Vazio>}
      </section>

      <DistribuicaoVoluntarios edicaoId={edicaoId} podeGerir={podeGerir} versao={versao} aoMudar={() => { consulta.recarregar(); setVersao((valor) => valor + 1); }} />

      {podeAdministrar ? <UsuariosPermissoes edicaoId={edicaoId} podeAlterar={podeAlterarAcesso} /> : null}

      {turmaModal !== undefined ? (
        <ModalTurma
          turma={turmaModal}
          aoFechar={() => setTurmaModal(undefined)}
          aoSalvar={async (corpo) => {
            if (turmaModal) await atualizarTurma(edicaoId, turmaModal.id, corpo);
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
            if (equipeModal) await atualizarEquipe(edicaoId, equipeModal.id, nome);
            else await criarEquipe(edicaoId, nome);
            concluir(equipeModal ? "Equipe atualizada." : "Equipe cadastrada.");
          }}
        />
      ) : null}
      {confirmacao ? (
        <ModalConfirmar
          titulo={confirmacao.acao === "excluir"
            ? `Excluir ${confirmacao.tipo === "turma" ? "turma" : "equipe"}`
            : `Desativar ${confirmacao.tipo === "turma" ? "turma" : "equipe"}`}
          descricao={confirmacao.acao === "excluir"
            ? `${confirmacao.registro.name} só pode ser excluída quando não houver matrículas, atribuições ou histórico. Se houver, desative o registro.`
            : `${confirmacao.registro.name} deixa de receber novas atribuições e continua disponível para consulta.`}
          confirmar={confirmacao.acao === "excluir" ? "Excluir" : "Desativar"}
          perigo={confirmacao.acao === "excluir"}
          aoFechar={() => setConfirmacao(null)}
          aoConfirmar={executarConfirmacao}
        />
      ) : null}
    </div>
  );
}
