import { useState } from "react";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { EstadoConsulta } from "@/components/ui/EstadoConsulta";
import { Vazio } from "@/components/ui/Vazio";
import { useRecurso } from "@/hooks/useRecurso";
import { mensagemDeErro } from "@/lib/erros";
import { cn } from "@/lib/utils";
import { permite } from "@/lib/permissoes";
import type { PropriedadesPagina } from "@/types/pagina";
import { CartaoApresentacaoTurmas } from "./components/CartaoApresentacaoTurmas";
import { CartaoTurma } from "./components/CartaoTurma";
import { DetalheTurma } from "./components/DetalheTurma";
import { FiltrosTurmas } from "./components/FiltrosTurmas";
import { ListaMatriculas } from "./components/ListaMatriculas";
import { useEnderecoTurma } from "./hooks/useEnderecoTurma";
import { executarAcaoInscricao, listarInscricoes, listarTurmasInscricao } from "./inscricoes.api";

export function Inscricoes({ edicao, dia, definirDia, edicoes = [], aoEscolherEdicao }: PropriedadesPagina) {
  return <TelaInscricoes key={edicao.id} edicao={edicao} dia={dia} definirDia={definirDia} edicoes={edicoes} aoEscolherEdicao={aoEscolherEdicao} />;
}

function TelaInscricoes({ edicao, dia, definirDia, edicoes = [], aoEscolherEdicao }: Pick<PropriedadesPagina, "edicao" | "dia" | "definirDia" | "edicoes" | "aoEscolherEdicao">) {
  const endereco = useEnderecoTurma(edicao.id);
  if (endereco.turmaId) {
    return <DetalheTurma key={endereco.turmaId} edicao={edicao} turmaId={endereco.turmaId} dia={dia} definirDia={definirDia} aoVoltar={endereco.fechar} />;
  }
  return <ListaInscricoes edicao={edicao} edicoes={edicoes} aoEscolherEdicao={aoEscolherEdicao} aoAbrirTurma={endereco.abrir} />;
}

function ListaInscricoes({ edicao, edicoes = [], aoEscolherEdicao, aoAbrirTurma }: Pick<PropriedadesPagina, "edicao" | "edicoes" | "aoEscolherEdicao"> & {
  aoAbrirTurma: (id: string) => void;
}) {
  const turmas = useRecurso(() => listarTurmasInscricao(edicao.id), [edicao.id]);
  const inscricoes = useRecurso(() => listarInscricoes(edicao.id), [edicao.id]);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const podeGerir = permite(edicao, "enrollments:manage") && !edicao.readOnly;
  const salas = turmas.dados ?? [];
  const lista = inscricoes.dados?.items ?? [];
  const carregando = turmas.carregando || inscricoes.carregando;

  async function executar(id: string, acao: string) {
    setErro("");
    setAviso("");
    try {
      await executarAcaoInscricao(edicao.id, id, acao);
      setAviso("Fila atualizada.");
      inscricoes.recarregar();
      turmas.recarregar();
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    }
  }

  return (
    <div className="grid gap-4">
      <CartaoApresentacaoTurmas total={salas.length} carregando={turmas.carregando && turmas.dados === null} restrita={!permite(edicao, "enrollments:manage")} />
      {!permite(edicao, "enrollments:manage") ? <Aviso>Você vê as turmas da sua abrangência. A reserva e a confirmação de vagas ficam com quem recebeu essa permissão.</Aviso> : null}
      <FiltrosTurmas edicao={edicao} edicoes={edicoes} aoEscolherEdicao={aoEscolherEdicao} />
      {erro ? <Alerta>{erro}</Alerta> : null}
      {aviso ? <Aviso>{aviso}</Aviso> : null}
      <EstadoConsulta erro={turmas.erro || inscricoes.erro} carregando={carregando && salas.length === 0 && lista.length === 0} rotulo="Carregando turmas e matrículas…">
        <div className={cn("grid gap-4", carregando && "opacity-60")} aria-busy={carregando}>
          {salas.length ? (
            <ul className="grid items-stretch gap-3 md:grid-cols-2 xl:grid-cols-3">
              {salas.map((turma) => <li key={turma.id} className="min-w-0"><CartaoTurma turma={turma} edicaoId={edicao.id} aoAbrir={aoAbrirTurma} /></li>)}
            </ul>
          ) : <Vazio>Nenhuma turma nesta edição.</Vazio>}
          <section className="grid gap-3" aria-labelledby="matriculas-titulo">
            <h2 id="matriculas-titulo" className="text-lg font-bold tracking-[-0.03em] text-[#243b56]">Matrículas</h2>
            {lista.length ? <ListaMatriculas itens={lista} podeGerir={podeGerir} aoExecutar={executar} /> : <Vazio>Nenhuma matrícula nesta página.</Vazio>}
          </section>
        </div>
      </EstadoConsulta>
    </div>
  );
}
