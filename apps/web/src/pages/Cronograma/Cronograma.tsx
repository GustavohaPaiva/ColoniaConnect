import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { Carregando } from "@/components/ui/Carregando";
import { useRecurso } from "@/hooks/useRecurso";
import { enviarFormulario } from "@/lib/formulario";
import { permite } from "@/lib/permissoes";
import { grantFor } from "@colonia/shared";
import { lancarAtividade, listarTurmasCronograma, obterProgramacao } from "./cronograma.api";
import { diaDoCronograma, diasDoCronograma } from "./cronograma.apresentacao";
import { SeletorDiaCronograma } from "./components/SeletorDiaCronograma";
import type { PropriedadesPagina } from "@/types/pagina";

export function Cronograma({ edicao, dia, definirDia }: PropriedadesPagina) {
  const dias = diasDoCronograma(edicao.operatingDays);
  const diaSelecionado = diaDoCronograma(dias, dia);
  const programacao = useRecurso(
    () => (diaSelecionado ? obterProgramacao(edicao.id, diaSelecionado) : Promise.resolve(null)),
    [edicao.id, diaSelecionado],
  );
  const podeLancar = permite(edicao, "schedule:create") && !edicao.readOnly && Boolean(diaSelecionado);
  const turmas = useRecurso(() => podeLancar ? listarTurmasCronograma(edicao.id).catch(() => []) : Promise.resolve([]), [edicao.id, podeLancar]);
  const [formulario, setFormulario] = useState({ title: "", startTime: "09:00", endTime: "10:00", wholeEdition: false, classroomId: "" });
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (diaSelecionado && diaSelecionado !== dia) definirDia(diaSelecionado);
  }, [dia, diaSelecionado, definirDia]);

  return <div className="grid gap-4">
    <SeletorDiaCronograma diasOficiais={dias} dia={diaSelecionado} aoMudar={definirDia} />
    {programacao.erro ? <Alerta>{programacao.erro}</Alerta> : null}
    {programacao.carregando && !programacao.dados ? <Carregando rotulo="Carregando a programação…" /> : null}
    {programacao.dados?.conflicts.map((conflito, indice) => <Alerta key={indice}>A programação geral “{conflito.general.title}” ({conflito.general.startTime}–{conflito.general.endTime}) prevalece sobre “{conflito.local.title}” ({conflito.local.startTime}–{conflito.local.endTime}). Realoque a atividade local; o horário dela não foi mudado.</Alerta>)}
    {diaSelecionado && programacao.dados ? <ol className="grid gap-2">{programacao.dados.activities.map((atividade) => <li key={String(atividade.id)} className="grid grid-cols-[88px_1fr] gap-3 rounded-xl bg-card p-3"><strong>{String(atividade.startTime)}</strong><span>{String(atividade.title)} <em className="text-sm">{atividade.origin === "GENERAL" ? "Geral" : "Local"}</em></span></li>)}</ol> : null}
    {podeLancar && <form className="grid gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]" onSubmit={(evento) => enviarFormulario(evento, async () => { await lancarAtividade(edicao.id, { title: formulario.title, date: diaSelecionado, startTime: formulario.startTime, endTime: formulario.endTime, wholeEdition: formulario.wholeEdition, classroomIds: formulario.classroomId ? [formulario.classroomId] : [] }); programacao.recarregar(); }, setErro, setAviso, "Atividade lançada.", setEnviando)}>
      <Campo rotulo="Atividade"><Entrada value={formulario.title} onChange={(evento) => setFormulario({ ...formulario, title: evento.target.value })} /></Campo>
      <div className="grid grid-cols-2 gap-3"><Campo rotulo="Início"><Entrada value={formulario.startTime} onChange={(evento) => setFormulario({ ...formulario, startTime: evento.target.value })} /></Campo><Campo rotulo="Fim"><Entrada value={formulario.endTime} onChange={(evento) => setFormulario({ ...formulario, endTime: evento.target.value })} /></Campo></div>
      {grantFor(edicao.permissions, "schedule:create")?.scope === "all" && <label className="text-xs font-[550] text-[#687f99]"><input type="checkbox" checked={formulario.wholeEdition} onChange={(evento) => setFormulario({ ...formulario, wholeEdition: evento.target.checked })} /> Toda a colônia</label>}
      <Campo rotulo="Turma"><Seletor valor={formulario.classroomId} aoMudar={(valor) => setFormulario({ ...formulario, classroomId: valor })} opcoes={[{ valor: "", rotulo: "Escolha uma turma" }, ...(turmas.dados?.map((turma) => ({ valor: String(turma.id), rotulo: String(turma.name) })) ?? [])]} /></Campo>
      <Button type="submit" loading={enviando}>Lançar</Button>{erro && <Alerta>{erro}</Alerta>}{aviso && <Aviso>{aviso}</Aviso>}
    </form>}
  </div>;
}
