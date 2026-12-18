import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { AreaTexto, Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { useRecurso } from "@/hooks/useRecurso";
import { mensagemDeErro } from "@/lib/erros";
import { enviarFormulario } from "@/lib/formulario";
import { nomesSituacao } from "@/lib/rotulos";
import { permite } from "@/lib/permissoes";
import { aprovarTarefa, concluirTarefa, criarTarefa, listarDestinosTarefa, listarTarefas } from "./tarefas.api";
import type { PropriedadesPagina } from "@/types/pagina";

function opcoesDestino(dados: { classrooms: Array<{ id: string; name: string }>; teams: Array<{ id: string; name: string }> } | null) {
  return [
    ...(dados?.classrooms.map((turma) => ({ valor: `classroom:${turma.id}`, rotulo: `Turma · ${turma.name}` })) ?? []),
    ...(dados?.teams.map((equipe) => ({ valor: `team:${equipe.id}`, rotulo: `Equipe · ${equipe.name}` })) ?? []),
  ];
}

function separarDestino(valor: string) {
  if (valor.startsWith("classroom:")) return { targetClassroomId: valor.slice("classroom:".length), targetTeamId: null };
  if (valor.startsWith("team:")) return { targetClassroomId: null, targetTeamId: valor.slice("team:".length) };
  return { targetClassroomId: null, targetTeamId: null };
}

export function Tarefas({ edicao }: PropriedadesPagina) {
  const tarefas = useRecurso(() => listarTarefas(edicao.id), [edicao.id]);
  const destinos = useRecurso(() => listarDestinosTarefa(edicao.id), [edicao.id]);
  const [titulo, setTitulo] = useState("");
  const [detalhes, setDetalhes] = useState("");
  const [destino, setDestino] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);
  const podeCriar = permite(edicao, "tasks:write") && !edicao.readOnly;
  const podeAprovar = permite(edicao, "tasks:approve") && !edicao.readOnly;
  const podeConcluir = permite(edicao, "tasks:complete") && !edicao.readOnly;
  const colunas = ["PENDING_APPROVAL", "READY", "DONE", "CANCELLED"];
  const opcoes = opcoesDestino(destinos.dados);
  const destinoAtual = opcoes.some((opcao) => opcao.valor === destino) ? destino : "";
  const alvo = separarDestino(destinoAtual);
  const responsaveis = (destinos.dados?.people ?? []).filter((pessoa) => (
    (alvo.targetClassroomId && pessoa.classroomIds.includes(alvo.targetClassroomId))
    || (alvo.targetTeamId && pessoa.teamIds.includes(alvo.targetTeamId))
  ));

  useEffect(() => {
    const lista = opcoesDestino(destinos.dados);
    if (lista.length === 1) setDestino((atual) => atual || lista[0]?.valor || "");
  }, [destinos.dados]);

  return <div className="grid gap-4">
    <div className="grid gap-3 lg:grid-cols-4">{colunas.map((situacao) => <section key={situacao} className="rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]"><h2 className="font-bold tracking-[-0.45px] text-[#344b65]">{nomesSituacao[situacao]}</h2><ul className="mt-2 grid gap-2">{tarefas.dados?.filter((tarefa) => tarefa.status === situacao).map((tarefa) => <li key={String(tarefa.id)} className="rounded-xl bg-secondary p-3"><strong>{String(tarefa.title)}</strong><p className="text-sm">{String(tarefa.details)}</p>{tarefa.assigneeName ? <p className="text-sm">Execução: {String(tarefa.assigneeName)}</p> : null}{podeAprovar && situacao === "PENDING_APPROVAL" && <Button className="mt-2" onClick={() => aprovarTarefa(edicao.id, tarefa.id).then(() => tarefas.recarregar()).catch((motivo) => setErro(mensagemDeErro(motivo)))}>Aprovar</Button>}{podeConcluir && situacao === "READY" && <Button className="mt-2" variant="outline" onClick={() => concluirTarefa(edicao.id, tarefa.id).then(() => tarefas.recarregar()).catch((motivo) => setErro(mensagemDeErro(motivo)))}>Concluir</Button>}</li>)}</ul></section>)}</div>
    {podeCriar && <form className="grid gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]" onSubmit={(evento) => enviarFormulario(evento, async () => {
      if (!destinoAtual) throw new Error("Escolha a turma ou a equipe da tarefa.");
      await criarTarefa(edicao.id, { title: titulo, details: detalhes, ...separarDestino(destinoAtual), assigneeVolunteerId: responsavel || null });
      setTitulo("");
      setDetalhes("");
      setResponsavel("");
      tarefas.recarregar();
    }, setErro, setAviso, "Tarefa registrada.", setEnviando)}>
      <Campo rotulo="Tarefa"><Entrada value={titulo} onChange={(evento) => setTitulo(evento.target.value)} /></Campo>
      <Campo rotulo="Detalhes"><AreaTexto value={detalhes} onChange={(evento) => setDetalhes(evento.target.value)} /></Campo>
      <Campo rotulo="Destino"><Seletor valor={destinoAtual} aoMudar={(valor) => { setDestino(valor); setResponsavel(""); }} placeholder="Escolha a turma ou a equipe" opcoes={[{ valor: "", rotulo: "Escolha a turma ou a equipe" }, ...opcoes]} /></Campo>
      <Campo rotulo="Responsável"><Seletor valor={responsaveis.some((pessoa) => pessoa.volunteerId === responsavel) ? responsavel : ""} aoMudar={setResponsavel} desabilitado={!destinoAtual} placeholder="Opcional" opcoes={[{ valor: "", rotulo: "Sem responsável definido" }, ...responsaveis.map((pessoa) => ({ valor: pessoa.volunteerId, rotulo: pessoa.name }))]} /></Campo>
      <Button type="submit" loading={enviando}>Criar tarefa</Button>{erro && <Alerta>{erro}</Alerta>}{aviso && <Aviso>{aviso}</Aviso>}
    </form>}
  </div>;
}
