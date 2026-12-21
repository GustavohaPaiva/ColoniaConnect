import { useState } from "react";
import {
  participationFunctionLabels,
  type DistributionParticipation,
  type DistributionPerson,
  type DistributionSnapshot,
} from "@colonia/shared";
import { Users } from "lucide-react";
import { IndicadorSecao, SecaoRecolhivel } from "@/components/ui/SecaoRecolhivel";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Carregando } from "@/components/ui/Carregando";
import { Vazio } from "@/components/ui/Vazio";
import { useRecurso } from "@/hooks/useRecurso";
import { cn } from "@/lib/utils";
import {
  obterDistribuicao,
  alterarParticipacao,
  alterarSituacaoParticipacao,
  distribuirVoluntarios,
} from "../distribuicao.api";
import {
  aplicarFiltros,
  filtrosDistribuicaoIniciais,
  type FiltrosDistribuicao,
  type OrdemDistribuicao,
} from "../distribuicao.apresentacao";
import { FiltrosDistribuicao as PainelFiltros } from "./FiltrosDistribuicao";
import { MenuAcoes, type ItemMenu } from "./MenuAcoes";
import {
  ModalAlterarParticipacao,
  ModalDistribuir,
  ModalSituacaoParticipacao,
  ModalVerParticipacoes,
} from "./ModalDistribuicao";

type Painel =
  | { tipo: "distribuir"; volunteerIds: string[] }
  | { tipo: "funcao" | "destino"; participationId: string }
  | { tipo: "situacao"; participationId: string; active: boolean }
  | { tipo: "ver"; volunteerId: string };

function Selo({
  children,
  tom,
}: {
  children: string;
  tom: "ativa" | "removida" | "varias";
}) {
  const classe =
    tom === "removida"
      ? "border-[#e2e6eb] bg-[#f3f5f7] text-[#66707c]"
      : tom === "varias"
        ? "border-[#f0dfc2] bg-[#fff8ef] text-[#8a5a12]"
        : "border-[#c7e6d6] bg-[#f3faf6] text-feedback-success";
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold",
        classe,
      )}
    >
      {children}
    </span>
  );
}

function Indicador({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div className="rounded-2xl border border-[#e2e9f1] bg-[#f8fbfe] px-3 py-3">
      <p className="text-[11px] font-semibold text-[#6d8298]">{rotulo}</p>
      <p className="mt-1 text-2xl font-bold tracking-[-0.4px] text-[#243b56]">
        {valor}
      </p>
    </div>
  );
}

export function DistribuicaoVoluntarios({
  edicaoId,
  podeGerir,
  versao,
  aberta,
  aoAlternar,
  aoMudar,
}: {
  edicaoId: string;
  podeGerir: boolean;
  versao: number;
  aberta: boolean;
  aoAlternar: () => void;
  aoMudar: () => void;
}) {
  const consulta = useRecurso(
    () => obterDistribuicao(edicaoId),
    [edicaoId, versao],
  );
  const [filtros, setFiltros] = useState<FiltrosDistribuicao>(
    filtrosDistribuicaoIniciais,
  );
  const [ordem, setOrdem] = useState<OrdemDistribuicao>("az");
  const [painel, setPainel] = useState<Painel | null>(null);
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");
  const dados = consulta.dados;

  function filtrar<K extends keyof FiltrosDistribuicao>(
    chave: K,
    valor: FiltrosDistribuicao[K],
  ) {
    setFiltros((atual) => ({ ...atual, [chave]: valor }));
  }

  function concluir(mensagem: string) {
    setErro("");
    setAviso(mensagem);
    setPainel(null);
    aoMudar();
  }

  const pessoas = dados ? aplicarFiltros(dados.people, filtros, ordem) : [];
  const pessoaDoPainel =
    dados && painel?.tipo === "ver"
      ? (dados.people.find(
          (pessoa) => pessoa.volunteerId === painel.volunteerId,
        ) ?? null)
      : null;

  return (
    <SecaoRecolhivel
      idTitulo="distribuicao-voluntarios"
      titulo="Distribuição de voluntários"
      descricao="Consulte onde cada pessoa atua, quem ainda não foi distribuído e as participações múltiplas. Os ajustes em lote ficam nos cards das turmas e equipes."
      icone={<Users className="size-4" aria-hidden />}
      indicadores={
        dados ? (
          <>
            <IndicadorSecao>
              {dados.summary.distributed === 1
                ? "1 distribuído"
                : `${dados.summary.distributed} distribuídos`}
            </IndicadorSecao>
            <IndicadorSecao>
              {dados.summary.undistributed === 1
                ? "1 não distribuído"
                : `${dados.summary.undistributed} não distribuídos`}
            </IndicadorSecao>
          </>
        ) : null
      }
      aberta={aberta}
      aoAlternar={aoAlternar}
    >
      {!dados && consulta.carregando ? (
        <Carregando rotulo="Carregando a distribuição…" />
      ) : null}
      {!dados && consulta.erro ? <Alerta>{consulta.erro}</Alerta> : null}
      {dados ? (
        <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador
          rotulo="Voluntários do cadastro"
          valor={dados.summary.registered}
        />
        <Indicador
          rotulo="Distribuídos nesta edição"
          valor={dados.summary.distributed}
        />
        <Indicador
          rotulo="Ainda não distribuídos"
          valor={dados.summary.undistributed}
        />
        <Indicador
          rotulo="Turmas e equipes sem coordenador"
          valor={dados.summary.withoutCoordinator}
        />
      </div>
      <div className="mt-4">
        <PainelFiltros
          filtros={filtros}
          ordem={ordem}
          turmas={dados.classrooms}
          equipes={dados.teams}
          aoFiltrar={filtrar}
          aoOrdenar={setOrdem}
          aoLimpar={() => {
            setFiltros(filtrosDistribuicaoIniciais);
            setOrdem("az");
          }}
        />
      </div>
      {aviso ? (
        <div className="mt-4">
          <Aviso>{aviso}</Aviso>
        </div>
      ) : null}
      {erro ? (
        <div className="mt-4">
          <Alerta>{erro}</Alerta>
        </div>
      ) : null}
      <Lista
        dados={dados}
        pessoas={pessoas}
        podeGerir={podeGerir}
        aoAbrir={setPainel}
      />
      {painel?.tipo === "distribuir" ? (
        <ModalDistribuir
          dados={dados}
          selecionadosIniciais={painel.volunteerIds}
          aoFechar={() => setPainel(null)}
          aoConfirmar={async (corpo) => {
            await distribuirVoluntarios(edicaoId, corpo);
            concluir("Voluntários distribuídos.");
          }}
        />
      ) : null}
      {painel?.tipo === "funcao" || painel?.tipo === "destino" ? (
        <ModalAlterarParticipacao
          dados={dados}
          participacaoId={painel.participationId}
          modo={painel.tipo}
          aoFechar={() => setPainel(null)}
          aoConfirmar={async (corpo) => {
            await alterarParticipacao(edicaoId, painel.participationId, corpo);
            concluir("Participação atualizada.");
          }}
        />
      ) : null}
      {painel?.tipo === "situacao" ? (
        <ModalSituacaoParticipacao
          dados={dados}
          participacaoId={painel.participationId}
          ativar={painel.active}
          aoFechar={() => setPainel(null)}
          aoConfirmar={async (corpo) => {
            await alterarSituacaoParticipacao(
              edicaoId,
              painel.participationId,
              corpo,
            );
            concluir(
              corpo.active
                ? "Participação reativada."
                : "Participação removida. O histórico permanece.",
            );
          }}
        />
      ) : null}
      {pessoaDoPainel ? (
        <ModalVerParticipacoes
          pessoa={pessoaDoPainel}
          aoFechar={() => setPainel(null)}
        />
      ) : null}
        </>
      ) : null}
    </SecaoRecolhivel>
  );
}

function Lista({
  dados,
  pessoas,
  podeGerir,
  aoAbrir,
}: {
  dados: DistributionSnapshot;
  pessoas: DistributionPerson[];
  podeGerir: boolean;
  aoAbrir: (painel: Painel) => void;
}) {
  if (dados.people.length === 0)
    return <Vazio>O cadastro ainda não tem voluntários.</Vazio>;
  if (pessoas.length === 0)
    return <Vazio>Nenhum voluntário encontrado com esses filtros.</Vazio>;
  return (
    <>
      <div className="mt-4 hidden overflow-x-auto md:block">
        <table className="w-full min-w-[40rem] border-separate border-spacing-0 text-left">
          <caption className="sr-only">Distribuição de voluntários</caption>
          <thead>
            <tr className="text-[11px] font-semibold tracking-[0.04em] text-[#6d8298]">
              <th className="border-b border-[#e2e9f1] px-3 py-2">
                Nome do voluntário
              </th>
              <th className="border-b border-[#e2e9f1] px-3 py-2">
                Turma ou equipe
              </th>
              <th className="border-b border-[#e2e9f1] px-3 py-2">Função</th>
              {podeGerir ? (
                <th className="border-b border-[#e2e9f1] px-3 py-2">
                  <span className="sr-only">Ações</span>
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {pessoas.map((pessoa, indice) => {
              const linhas = pessoa.participations.length
                ? pessoa.participations
                : [null];
              const varias =
                pessoa.participations.filter((item) => item.active).length >= 2;
              const faixa = indice % 2 === 0 ? "bg-white" : "bg-[#f8fbfe]";
              return linhas.map((participacao, linha) => (
                <tr
                  key={participacao?.id ?? pessoa.volunteerId}
                  className={faixa}
                >
                  {linha === 0 ? (
                    <th
                      scope="rowgroup"
                      rowSpan={linhas.length}
                      className={cn(
                        "border-b border-[#e2e9f1] px-3 py-3 align-top text-sm font-bold text-[#243b56]",
                        varias && "border-l-4 border-l-brand",
                      )}
                    >
                      {pessoa.fullName}
                      {varias ? (
                        <span className="mt-1 block">
                          <Selo tom="varias">Várias participações</Selo>
                        </span>
                      ) : null}
                    </th>
                  ) : null}
                  <td className="border-b border-[#e2e9f1] px-3 py-3 text-sm text-[#243b56]">
                    {participacao ? (
                      <>
                        <span className="block font-semibold">
                          {participacao.destination.name}
                        </span>
                        <span className="text-xs text-[#6d8298]">
                          {participacao.destination.kind === "classroom"
                            ? "Turma"
                            : "Equipe"}
                        </span>
                      </>
                    ) : (
                      "Sem atribuição nesta edição"
                    )}
                  </td>
                  <td className="border-b border-[#e2e9f1] px-3 py-3 text-sm text-[#243b56]">
                    {participacao ? (
                      <span className="inline-flex flex-wrap items-center gap-2">
                        {
                          participationFunctionLabels[
                            participacao.participationFunction
                          ]
                        }
                        <Selo tom={participacao.active ? "ativa" : "removida"}>
                          {participacao.active ? "Ativa" : "Removida"}
                        </Selo>
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  {podeGerir ? (
                    <td className="border-b border-[#e2e9f1] px-3 py-3 text-right">
                      <MenuAcoes
                        rotulo={pessoa.fullName}
                        itens={
                          participacao
                            ? acoesDaLinha(pessoa, participacao, aoAbrir)
                            : acoesDaPessoa(pessoa, aoAbrir)
                        }
                      />
                    </td>
                  ) : null}
                </tr>
              ));
            })}
          </tbody>
        </table>
      </div>
      <ul className="mt-4 grid gap-3 md:hidden">
        {pessoas.map((pessoa) => {
          const varias =
            pessoa.participations.filter((item) => item.active).length >= 2;
          return (
            <li key={pessoa.volunteerId}>
              <article
                className={cn(
                  "grid gap-3 rounded-2xl border border-[#e2e9f1] bg-white p-4",
                  varias && "border-l-4 border-l-brand",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-[15px] font-bold text-[#243b56]">
                      {pessoa.fullName}
                    </h4>
                    {varias ? (
                      <span className="mt-1 block">
                        <Selo tom="varias">Várias participações</Selo>
                      </span>
                    ) : null}
                  </div>
                  {podeGerir ? (
                    <MenuAcoes
                      rotulo={pessoa.fullName}
                      itens={acoesDaPessoa(pessoa, aoAbrir)}
                    />
                  ) : null}
                </div>
                {pessoa.participations.length === 0 ? (
                  <p className="text-sm text-[#6d8298]">
                    Sem atribuição nesta edição
                  </p>
                ) : (
                  <ul className="grid gap-2">
                    {pessoa.participations.map((participacao) => (
                      <li
                        key={participacao.id}
                        className="rounded-xl bg-[#f8fbfe] px-3 py-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-[#243b56]">
                              {participacao.destination.name}
                            </p>
                            <p className="mt-1 text-xs text-[#6d8298]">
                              {participacao.destination.kind === "classroom"
                                ? "Turma"
                                : "Equipe"}{" "}
                              ·{" "}
                              {
                                participationFunctionLabels[
                                  participacao.participationFunction
                                ]
                              }
                            </p>
                          </div>
                          {podeGerir ? (
                            <MenuAcoes
                              rotulo={`${pessoa.fullName} em ${participacao.destination.name}`}
                              itens={acoesDaParticipacao(participacao, aoAbrir)}
                            />
                          ) : null}
                        </div>
                        <div className="mt-2">
                          <Selo
                            tom={participacao.active ? "ativa" : "removida"}
                          >
                            {participacao.active ? "Ativa" : "Removida"}
                          </Selo>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function acoesDaPessoa(
  pessoa: DistributionPerson,
  aoAbrir: (painel: Painel) => void,
): ItemMenu[] {
  const distribuida = pessoa.participations.some((item) => item.active);
  return [
    {
      id: "distribuir",
      rotulo: distribuida ? "Adicionar participação" : "Distribuir",
      aoEscolher: () =>
        aoAbrir({ tipo: "distribuir", volunteerIds: [pessoa.volunteerId] }),
    },
    {
      id: "ver",
      rotulo: "Ver participações",
      aoEscolher: () =>
        aoAbrir({ tipo: "ver", volunteerId: pessoa.volunteerId }),
    },
  ];
}

function acoesDaParticipacao(
  participacao: DistributionParticipation,
  aoAbrir: (painel: Painel) => void,
): ItemMenu[] {
  return [
    {
      id: "funcao",
      rotulo: "Alterar função",
      aoEscolher: () =>
        aoAbrir({ tipo: "funcao", participationId: participacao.id }),
    },
    ...(participacao.active
      ? [
          {
            id: "destino",
            rotulo: "Alterar destino",
            aoEscolher: () =>
              aoAbrir({ tipo: "destino", participationId: participacao.id }),
          },
          {
            id: "remover",
            rotulo: "Remover participação",
            perigo: true,
            aoEscolher: () =>
              aoAbrir({
                tipo: "situacao",
                participationId: participacao.id,
                active: false,
              }),
          },
        ]
      : [
          {
            id: "reativar",
            rotulo: "Reativar participação",
            aoEscolher: () =>
              aoAbrir({
                tipo: "situacao",
                participationId: participacao.id,
                active: true,
              }),
          },
        ]),
  ];
}

function acoesDaLinha(
  pessoa: DistributionPerson,
  participacao: DistributionParticipation,
  aoAbrir: (painel: Painel) => void,
): ItemMenu[] {
  return [
    ...acoesDaPessoa(pessoa, aoAbrir).filter(
      (item) => item.id === "distribuir",
    ),
    ...acoesDaParticipacao(participacao, aoAbrir),
    {
      id: "ver",
      rotulo: "Ver participações",
      aoEscolher: () =>
        aoAbrir({ tipo: "ver", volunteerId: pessoa.volunteerId }),
    },
  ];
}
