import { useState } from "react";
import { roleLabels } from "@colonia/shared";
import { Button } from "@/components/ui/button";
import { Entrada } from "@/components/ui/Entrada";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { CampoDia } from "@/components/ui/CampoDia";
import { EstadoConsulta } from "@/components/ui/EstadoConsulta";
import { useRecurso } from "@/hooks/useRecurso";
import { mensagemDeErro } from "@/lib/erros";
import { enviarFormulario } from "@/lib/formulario";
import { encerrarChamada, listarChamadas, listarEquipeDia, marcarChamada, marcarEquipe, reabrirChamada, salvarVisitantes } from "./chamada.api";
import type { PropriedadesPagina } from "@/types/pagina";

export function Chamada({ edicao, dia, definirDia }: PropriedadesPagina) {
  const chamadas = useRecurso(() => listarChamadas(edicao.id, dia), [edicao.id, dia]);
  const equipe = useRecurso(() => listarEquipeDia(edicao.id, dia), [edicao.id, dia]);
  const [visitantes, setVisitantes] = useState("");
  const [justificativa, setJustificativa] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviandoVisitantes, setEnviandoVisitantes] = useState(false);
  async function registrar(pedido: Promise<unknown>) {
    setErro(""); try { await pedido; setAviso("Presença registrada."); chamadas.recarregar(); equipe.recarregar(); } catch (motivo) { setErro(mensagemDeErro(motivo)); }
  }
  return <div className="grid gap-4">
    <CampoDia valor={dia} minimo={edicao.startDate} maximo={edicao.endDate} aoMudar={definirDia} />
    {erro && <Alerta>{erro}</Alerta>}{aviso && <Aviso>{aviso}</Aviso>}
    <EstadoConsulta erro={chamadas.erro} carregando={chamadas.carregando} rotulo="Carregando chamada…">{chamadas.dados?.calls.map((chamada) => <section key={String(chamada.id)} className="rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf1f6] pb-[17px]"><h2 className="text-xl font-bold tracking-[-0.45px] text-[#344b65]">{String(chamada.name)}</h2><p className="text-sm">{chamada.closed ? "Encerrada" : "Aberta"} · {String(chamada.unmarked)} sem marcação</p></header>
      <ul className="mt-3 grid gap-2">{(chamada.children as Array<Record<string, string | null>>).map((crianca) => <li key={String(crianca.enrollmentId)} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf1f6] py-[13px] text-xs"><span>{crianca.name}</span><span className="flex gap-2"><Button variant={crianca.status === "PRESENT" ? "default" : "outline"} disabled={Boolean(chamada.closed) || edicao.readOnly} onClick={() => registrar(marcarChamada(edicao.id, chamada.id, dia, crianca.enrollmentId, "PRESENT"))}>Presente</Button><Button variant={crianca.status === "ABSENT" ? "default" : "outline"} disabled={Boolean(chamada.closed) || edicao.readOnly} onClick={() => registrar(marcarChamada(edicao.id, chamada.id, dia, crianca.enrollmentId, "ABSENT"))}>Ausente</Button></span></li>)}</ul>
      {!edicao.readOnly && !chamada.closed && <Button className="mt-3" onClick={() => encerrarChamada(edicao.id, chamada.id, dia).then(() => { setAviso("Chamada encerrada."); chamadas.recarregar(); }).catch((motivo) => setErro(mensagemDeErro(motivo)))}>Encerrar chamada</Button>}
      {!edicao.readOnly && Boolean(chamada.closed) && <FormularioReabertura valor={justificativa} aoMudar={setJustificativa} aoEnviar={() => reabrirChamada(edicao.id, chamada.id, dia, justificativa)} definirErro={setErro} definirAviso={setAviso} />}
    </section>)}</EstadoConsulta>
    <section className="rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]"><h2 className="text-xl font-bold tracking-[-0.45px] text-[#344b65]">Equipe</h2><p className="text-sm">Presentes marcados: {equipe.dados?.present ?? "…"} · Sem marcação: {equipe.dados?.unmarked ?? "…"}. O total não é lançado de novo à parte.</p>
      <ul className="mt-3 grid gap-2">{equipe.dados?.people.map((pessoa) => <li key={String(pessoa.volunteerId)} className="flex flex-wrap justify-between gap-2"><span>{pessoa.name} · {roleLabels[String(pessoa.role)] ?? pessoa.role}</span><span className="flex gap-2"><Button variant="outline" disabled={edicao.readOnly} onClick={() => registrar(marcarEquipe(edicao.id, dia, pessoa.volunteerId, "PRESENT"))}>Presente</Button><Button variant="outline" disabled={edicao.readOnly} onClick={() => registrar(marcarEquipe(edicao.id, dia, pessoa.volunteerId, "ABSENT"))}>Ausente</Button></span></li>)}</ul>
    </section>
    {edicao.role === "COORDINATION" && <form className="rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]" onSubmit={(evento) => enviarFormulario(evento, () => salvarVisitantes(edicao.id, dia, Number(visitantes)), setErro, setAviso, "Visitantes informados.", setEnviandoVisitantes)}>
      <Campo rotulo="Visitantes no dia, sem cadastro nominal"><Entrada inputMode="numeric" value={visitantes} onChange={(evento) => setVisitantes(evento.target.value)} /></Campo>
      <Button className="mt-3" type="submit" loading={enviandoVisitantes}>Salvar visitantes</Button>
    </form>}
  </div>;
}

function FormularioReabertura({ valor, aoMudar, aoEnviar, definirErro, definirAviso }: {
  valor: string;
  aoMudar: (valor: string) => void;
  aoEnviar: () => Promise<unknown>;
  definirErro: (valor: string) => void;
  definirAviso: (valor: string) => void;
}) {
  const [enviando, setEnviando] = useState(false);
  return <form className="mt-3 grid gap-2" onSubmit={(evento) => enviarFormulario(evento, async () => { await aoEnviar(); }, definirErro, definirAviso, "Chamada reaberta.", setEnviando)}>
    <Campo rotulo="Justificativa da reabertura"><Entrada value={valor} onChange={(evento) => aoMudar(evento.target.value)} /></Campo>
    <Button type="submit" loading={enviando}>Reabrir</Button>
  </form>;
}
