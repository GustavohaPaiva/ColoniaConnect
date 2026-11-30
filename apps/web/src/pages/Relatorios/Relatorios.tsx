import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Alerta } from "@/components/ui/Alerta";
import { mensagemDeErro } from "@/lib/erros";
import { baixarRelatorio } from "./relatorios.api";
import type { PropriedadesPagina } from "@/types/pagina";

export function Relatorios({ edicao, dia }: PropriedadesPagina) {
  const [erro, setErro] = useState("");
  const tipos = [
    ["enrollments", "Inscrições e turmas"], ["attendance", "Presença"], ["kitchen", "Restrições para a cozinha"], ["finance", "Financeiro"], ["operations", "Tarefas e ocorrências"],
  ] as const;
  return <div className="grid gap-3">{tipos.map(([tipo, rotulo]) => <article key={tipo} className="flex flex-wrap items-center justify-between gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]"><h2 className="font-bold tracking-[-0.45px] text-[#344b65]">{rotulo}</h2><span className="flex gap-2"><Button variant="outline" onClick={() => baixarRelatorio(edicao.id, tipo, "csv", dia, edicao.classroomId).catch((motivo) => setErro(mensagemDeErro(motivo)))}>Planilha</Button><Button variant="outline" onClick={() => baixarRelatorio(edicao.id, tipo, "pdf", dia, edicao.classroomId).catch((motivo) => setErro(mensagemDeErro(motivo)))}>PDF</Button></span></article>)}{erro && <Alerta>{erro}</Alerta>}</div>;
}
