import { useState } from "react";
import { participationFunctionLabels } from "@colonia/shared";
import { Shield } from "lucide-react";
import { IndicadorSecao, SecaoRecolhivel } from "@/components/ui/SecaoRecolhivel";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { Carregando } from "@/components/ui/Carregando";
import { Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { Vazio } from "@/components/ui/Vazio";
import { Button } from "@/components/ui/button";
import { useRecurso } from "@/hooks/useRecurso";
import { cn } from "@/lib/utils";
import { obterAcessos, type ListaAcesso, type PessoaAcesso } from "../acesso.api";
import {
  filtrarAcessos, filtrosAcessoIniciais, rotuloSituacaoAcesso, situacaoAcesso, textoParticipacoes,
  type FiltrosAcesso,
} from "../acesso.apresentacao";
import { PainelAcesso } from "./PainelAcesso";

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

export function UsuariosPermissoes({ edicaoId, podeAlterar, aberta, aoAlternar }: { edicaoId: string; podeAlterar: boolean; aberta: boolean; aoAlternar: () => void }) {
  const consulta = useRecurso(() => obterAcessos(edicaoId), [edicaoId]);
  const [filtros, setFiltros] = useState<FiltrosAcesso>(filtrosAcessoIniciais);
  const [painel, setPainel] = useState<{ volunteerId: string; modo: "criar" | "gerir" } | null>(null);
  const [aviso, setAviso] = useState("");
  const dados = consulta.dados;
  const pessoas = dados ? filtrarAcessos(dados.people, filtros) : [];

  return (
    <SecaoRecolhivel
      idTitulo="usuarios-permissoes"
      titulo="Usuários e permissões"
      descricao="Qualquer pessoa do cadastro pode receber acesso a esta edição, com ou sem participação. A função não libera módulos sozinha."
      icone={<Shield className="size-4" aria-hidden />}
      indicadores={dados ? (
        <>
          <IndicadorSecao>{dados.summary.activeAccess === 1 ? "1 acesso ativo" : `${dados.summary.activeAccess} acessos ativos`}</IndicadorSecao>
          <IndicadorSecao>{dados.summary.withoutAccount === 1 ? "1 sem conta" : `${dados.summary.withoutAccount} sem conta`}</IndicadorSecao>
        </>
      ) : null}
      aberta={aberta}
      aoAlternar={aoAlternar}
    >
      {!dados && consulta.carregando ? <Carregando rotulo="Carregando usuários e permissões…" /> : null}
      {!dados && consulta.erro ? <Alerta>{consulta.erro}</Alerta> : null}
      {dados ? (
        <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador rotulo="Pessoas com acesso ativo" valor={dados.summary.activeAccess} />
        <Indicador rotulo="Pessoas com acesso desabilitado" valor={dados.summary.disabledAccess} />
        <Indicador rotulo="Pessoas sem conta" valor={dados.summary.withoutAccount} />
        <Indicador rotulo="Contas sem acesso nesta edição" valor={dados.summary.withoutEditionAccess} />
      </div>
      <Filtros dados={dados} filtros={filtros} aoFiltrar={(chave, valor) => setFiltros((atual) => ({ ...atual, [chave]: valor }))} aoLimpar={() => setFiltros(filtrosAcessoIniciais)} />
      {aviso ? <div className="mt-4"><Aviso>{aviso}</Aviso></div> : null}
      {consulta.erro ? <div className="mt-4"><Alerta>{consulta.erro}</Alerta></div> : null}
      <Lista
        pessoas={pessoas}
        total={dados.people.length}
        podeAlterar={podeAlterar}
        aoCriar={(volunteerId) => { setAviso(""); setPainel({ volunteerId, modo: "criar" }); }}
        aoGerir={(volunteerId) => { setAviso(""); setPainel({ volunteerId, modo: "gerir" }); }}
      />
      {painel ? (
        <PainelAcesso
          edicaoId={edicaoId}
          dados={dados}
          volunteerId={painel.volunteerId}
          modo={painel.modo}
          podeAlterar={podeAlterar}
          aoFechar={() => setPainel(null)}
          aoConcluir={(mensagem) => { setAviso(mensagem); setPainel(null); consulta.recarregar(); }}
        />
      ) : null}
        </>
      ) : null}
    </SecaoRecolhivel>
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
        <Seletor valor={filtros.classroomId} aoMudar={(valor) => aoFiltrar("classroomId", valor)} opcoes={[{ valor: "", rotulo: "Todas as turmas" }, ...dados.classrooms.filter((item) => item.active).map((item) => ({ valor: item.id, rotulo: item.name }))]} />
      </Campo>
      <Campo rotulo="Equipe">
        <Seletor valor={filtros.teamId} aoMudar={(valor) => aoFiltrar("teamId", valor)} opcoes={[{ valor: "", rotulo: "Todas as equipes" }, ...dados.teams.filter((item) => item.active).map((item) => ({ valor: item.id, rotulo: item.name }))]} />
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
  if (pessoa.access) {
    return (
      <Button type="button" variant="outline" className="h-9 min-h-9 px-3 text-xs" onClick={() => aoGerir(pessoa.volunteerId)}>
        Gerenciar
      </Button>
    );
  }
  if (!podeAlterar) return null;
  return (
    <Button type="button" className="h-9 min-h-9 px-3 text-xs" onClick={() => aoCriar(pessoa.volunteerId)}>
      Liberar acesso
    </Button>
  );
}
