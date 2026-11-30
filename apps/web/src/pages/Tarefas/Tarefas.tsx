import { useState } from "react";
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
import { aprovarTarefa, concluirTarefa, criarTarefa, listarEquipesTarefa, listarTarefas } from "./tarefas.api";
import type { PropriedadesPagina } from "@/types/pagina";

export function Tarefas({ edicao }: PropriedadesPagina) {
  const tarefas = useRecurso(() => listarTarefas(edicao.id), [edicao.id]);
  const equipes = useRecurso(() => listarEquipesTarefa(edicao.id), [edicao.id]);
  const [formulario, setFormulario] = useState({ title: "", details: "", targetTeamId: "", targetClassroomId: edicao.classroomId ?? "" });
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);
  const colunas = ["PENDING_APPROVAL", "READY", "DONE", "CANCELLED"];
  return <div className="grid gap-4">
    <div className="grid gap-3 lg:grid-cols-4">{colunas.map((situacao) => <section key={situacao} className="rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]"><h2 className="font-bold tracking-[-0.45px] text-[#344b65]">{nomesSituacao[situacao]}</h2><ul className="mt-2 grid gap-2">{tarefas.dados?.filter((tarefa) => tarefa.status === situacao).map((tarefa) => <li key={String(tarefa.id)} className="rounded-xl bg-secondary p-3"><strong>{String(tarefa.title)}</strong><p className="text-sm">{String(tarefa.details)}</p>{tarefa.assigneeName ? <p className="text-sm">Execução: {String(tarefa.assigneeName)}</p> : null}{!edicao.readOnly && situacao === "PENDING_APPROVAL" && edicao.role === "COORDINATION" && <Button className="mt-2" onClick={() => aprovarTarefa(edicao.id, tarefa.id).then(() => tarefas.recarregar()).catch((motivo) => setErro(mensagemDeErro(motivo)))}>Aprovar</Button>}{!edicao.readOnly && situacao === "READY" && <Button className="mt-2" variant="outline" onClick={() => concluirTarefa(edicao.id, tarefa.id).then(() => tarefas.recarregar()).catch((motivo) => setErro(mensagemDeErro(motivo)))}>Concluir</Button>}</li>)}</ul></section>)}</div>
    {!edicao.readOnly && <form className="grid gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]" onSubmit={(evento) => enviarFormulario(evento, async () => { await criarTarefa(edicao.id, { title: formulario.title, details: formulario.details, targetTeamId: formulario.targetTeamId || null, targetClassroomId: formulario.targetClassroomId || null }); tarefas.recarregar(); }, setErro, setAviso, "Tarefa registrada.", setEnviando)}>
      <Campo rotulo="Tarefa"><Entrada value={formulario.title} onChange={(evento) => setFormulario({ ...formulario, title: evento.target.value })} /></Campo>
      <Campo rotulo="Detalhes"><AreaTexto value={formulario.details} onChange={(evento) => setFormulario({ ...formulario, details: evento.target.value })} /></Campo>
      {edicao.role === "CLASS_COORDINATOR" ? <input type="hidden" value={formulario.targetClassroomId} /> : <Campo rotulo="Equipe de destino"><Seletor valor={formulario.targetTeamId} aoMudar={(valor) => setFormulario({ ...formulario, targetTeamId: valor, targetClassroomId: "" })} opcoes={[{ valor: "", rotulo: "Escolha" }, ...(equipes.dados?.map((equipe) => ({ valor: String(equipe.id), rotulo: String(equipe.name) })) ?? [])]} /></Campo>}
      <Button type="submit" loading={enviando}>Criar tarefa</Button>{erro && <Alerta>{erro}</Alerta>}{aviso && <Aviso>{aviso}</Aviso>}
    </form>}
  </div>;
}
