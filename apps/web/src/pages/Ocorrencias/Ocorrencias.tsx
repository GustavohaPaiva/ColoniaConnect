import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AreaTexto } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { EstadoConsulta } from "@/components/ui/EstadoConsulta";
import { Vazio } from "@/components/ui/Vazio";
import { useRecurso } from "@/hooks/useRecurso";
import { enviarFormulario } from "@/lib/formulario";
import { nomesNivel, nomesSituacao, nomesTipo } from "@/lib/rotulos";
import { listarCriancas } from "@/pages/Criancas/criancas.api";
import { listarOcorrencias, registrarOcorrencia } from "./ocorrencias.api";
import { permite } from "@/lib/permissoes";
import type { PropriedadesPagina } from "@/types/pagina";

export function Ocorrencias({ edicao }: PropriedadesPagina) {
  const lista = useRecurso(() => listarOcorrencias(edicao.id), [edicao.id]);
  const criancas = useRecurso(() => listarCriancas(edicao.id), [edicao.id]);
  const [formulario, setFormulario] = useState({ enrollmentId: "", type: "BEHAVIOR", level: "GREEN", alertCoordination: false, description: "" });
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);
  return <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
    <EstadoConsulta erro={lista.erro} carregando={lista.carregando} rotulo="Carregando ocorrências…"><div className="grid gap-3">{lista.dados?.map((item) => <article key={String(item.id)} className="rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]" style={{ borderLeft: `8px solid ${item.level === "RED" ? "#a12632" : item.level === "ORANGE" ? "#d06a1f" : item.level === "YELLOW" ? "#b8860b" : "#1f7a4d"}` }}><h2 className="font-bold tracking-[-0.45px]">{String(item.child)} · {nomesTipo[item.type as keyof typeof nomesTipo]}</h2><p>{String(item.description)}</p><p className="text-sm">Cor {nomesNivel[item.level as keyof typeof nomesNivel]} · {item.alertCoordination ? "Aviso à coordenação marcado à parte" : "Sem aviso à coordenação"} · {nomesSituacao[String(item.status)]}</p></article>)}{!lista.dados?.length && <Vazio>Nenhuma ocorrência registrada.</Vazio>}</div></EstadoConsulta>
    {!edicao.readOnly && permite(edicao, "occurrences:write") && <form className="grid gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]" onSubmit={(evento) => enviarFormulario(evento, async () => { await registrarOcorrencia(edicao.id, formulario); lista.recarregar(); }, setErro, setAviso, "Ocorrência registrada.", setEnviando)}>
      <Campo rotulo="Criança"><Seletor valor={formulario.enrollmentId} aoMudar={(valor) => setFormulario({ ...formulario, enrollmentId: valor })} opcoes={[{ valor: "", rotulo: "Escolha" }, ...(criancas.dados?.filter((crianca) => crianca.status === "CONFIRMED").map((crianca) => ({ valor: crianca.enrollmentId, rotulo: crianca.fullName })) ?? [])]} /></Campo>
      <Campo rotulo="Tipo"><Seletor valor={formulario.type} aoMudar={(valor) => setFormulario({ ...formulario, type: valor })} opcoes={Object.entries(nomesTipo).map(([valor, rotulo]) => ({ valor, rotulo }))} /></Campo>
      <Campo rotulo="Classificação manual"><Seletor valor={formulario.level} aoMudar={(valor) => setFormulario({ ...formulario, level: valor })} opcoes={Object.entries(nomesNivel).map(([valor, rotulo]) => ({ valor, rotulo }))} /></Campo>
      <label className="text-xs font-[550] text-[#687f99]"><input type="checkbox" checked={formulario.alertCoordination} onChange={(evento) => setFormulario({ ...formulario, alertCoordination: evento.target.checked })} /> Avisar a coordenação geral agora. A cor não faz isso sozinha.</label>
      <Campo rotulo="Descrição"><AreaTexto value={formulario.description} onChange={(evento) => setFormulario({ ...formulario, description: evento.target.value })} /></Campo>
      <Button type="submit" loading={enviando}>Registrar</Button>{erro && <Alerta>{erro}</Alerta>}{aviso && <Aviso>{aviso}</Aviso>}
    </form>}
  </div>;
}
