import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { EstadoConsulta } from "@/components/ui/EstadoConsulta";
import { Vazio } from "@/components/ui/Vazio";
import { useRecurso } from "@/hooks/useRecurso";
import { mensagemDeErro } from "@/lib/erros";
import { nomesSituacao } from "@/lib/rotulos";
import { executarAcaoInscricao, listarInscricoes, listarTurmasInscricao } from "./inscricoes.api";
import type { PropriedadesPagina } from "@/types/pagina";

export function Inscricoes({ edicao }: PropriedadesPagina) {
  const turmas = useRecurso(() => listarTurmasInscricao(edicao.id), [edicao.id]);
  const inscricoes = useRecurso(() => listarInscricoes(edicao.id), [edicao.id]);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  async function executar(id: string, acao: string) {
    setErro(""); setAviso("");
    try { await executarAcaoInscricao(edicao.id, id, acao); setAviso("Fila atualizada."); inscricoes.recarregar(); turmas.recarregar(); }
    catch (motivo) { setErro(mensagemDeErro(motivo)); }
  }
  return <EstadoConsulta erro={turmas.erro || inscricoes.erro} carregando={turmas.carregando || inscricoes.carregando} rotulo="Carregando turmas e fila…"><div className="grid gap-4">
    {erro && <Alerta>{erro}</Alerta>}{aviso && <Aviso>{aviso}</Aviso>}
    <div className="grid gap-3 md:grid-cols-3">{turmas.dados?.map((turma) => <article key={String(turma.id)} className="rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]"><h2 className="font-bold tracking-[-0.45px] text-[#344b65]">{turma.name}</h2><p className="text-sm">Confirmadas {turma.confirmed} · Reservadas {turma.reserved} · Fila {turma.waitlisted} · Limite {turma.capacity}</p><div className="mt-2 h-2 rounded-full bg-secondary"><span className="block h-2 rounded-full bg-brand" style={{ width: `${Math.min(100, Number(turma.confirmed) + Number(turma.reserved)) / Number(turma.capacity) * 100}%` }} /></div></article>)}</div>
    <ol className="grid gap-2">{inscricoes.dados?.items.map((item, indice) => <li key={String(item.id)} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card p-3"><div><strong>{indice + 1}. {(item.child as { fullName: string }).fullName}</strong><p className="text-sm">{nomesSituacao[String(item.status)]} · {(item.classroom as { name: string } | null)?.name ?? "Sem turma"}</p></div>
      {edicao.role === "COORDINATION" && !edicao.readOnly && <div className="flex gap-2">{item.status === "WAITLISTED" && <Button onClick={() => executar(String(item.id), "offer")}>Reservar vaga</Button>}{item.status === "RESERVED" && <Button onClick={() => executar(String(item.id), "accept")}>Confirmar</Button>}{item.status === "RESERVED" && <Button variant="outline" onClick={() => executar(String(item.id), "refuse")}>Recusa</Button>}</div>}
    </li>)}</ol>
    {!inscricoes.dados?.items.length && <Vazio>Nenhuma inscrição nesta página.</Vazio>}
  </div></EstadoConsulta>;
}
