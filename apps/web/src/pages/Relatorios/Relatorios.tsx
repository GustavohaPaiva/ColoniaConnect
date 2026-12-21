import { useState } from "react";
import { operationalDayForModules, operationalEditionDays } from "@colonia/shared";
import { Button } from "@/components/ui/button";
import { Alerta } from "@/components/ui/Alerta";
import { Campo } from "@/components/ui/Campo";
import { Seletor } from "@/components/ui/Seletor";
import { Vazio } from "@/components/ui/Vazio";
import { useRecurso } from "@/hooks/useRecurso";
import { formatarDataBrasileira } from "@/lib/datas";
import { mensagemDeErro } from "@/lib/erros";
import { permite } from "@/lib/permissoes";
import { baixarRelatorio, listarTurmasRelatorio } from "./relatorios.api";
import type { PropriedadesPagina } from "@/types/pagina";

const tiposOperacionais = new Set(["attendance", "kitchen", "operations"]);

export function Relatorios({ edicao, dia, definirDia }: PropriedadesPagina) {
  const diasOperacionais = operationalEditionDays(edicao.operatingDays);
  const diaOperacional = operationalDayForModules(edicao.operatingDays, dia);
  const [erro, setErro] = useState("");
  const [turmaId, setTurmaId] = useState("");
  const podeTurmas = permite(edicao, "classrooms:read");
  const turmas = useRecurso(
    () => podeTurmas ? listarTurmasRelatorio(edicao.id) : Promise.resolve([]),
    [edicao.id, podeTurmas],
  );
  const tipos = [
    ["enrollments", "Inscrições e turmas", "enrollments:export"],
    ["attendance", "Presença", "attendance:export"],
    ["kitchen", "Restrições para a cozinha", "kitchen:export"],
    ["finance", "Financeiro", "finance:export"],
    ["operations", permite(edicao, "occurrences:read") ? "Tarefas e ocorrências" : "Tarefas", "tasks:export"],
  ] as const;
  const visiveis = tipos.filter(([, , permissao]) => permite(edicao, permissao));
  const opcoes = (turmas.dados ?? []).map((turma) => ({ valor: turma.id, rotulo: turma.name }));
  const turmaAtual = opcoes.some((opcao) => opcao.valor === turmaId) ? turmaId : "";
  const precisaDiaOperacional = visiveis.some(([tipo]) => tiposOperacionais.has(tipo));
  return <div className="grid gap-3">
    {precisaDiaOperacional ? (
      diasOperacionais.length ? (
        <div className="max-w-md">
          <Campo rotulo="Dia da colônia">
            <Seletor valor={diaOperacional} aoMudar={definirDia} rotuloAcessivel="Dia da colônia" opcoes={diasOperacionais.map((item) => ({ valor: item, rotulo: formatarDataBrasileira(item) }))} />
          </Campo>
        </div>
      ) : <Vazio>Não há sábados ou domingos cadastrados para os relatórios operacionais.</Vazio>
    ) : null}
    {visiveis.length && opcoes.length > 1 ? (
      <div className="max-w-md">
        <Campo rotulo="Turma do relatório">
          <Seletor valor={turmaAtual} aoMudar={setTurmaId} rotuloAcessivel="Turma do relatório" opcoes={[{ valor: "", rotulo: "Todas as turmas autorizadas" }, ...opcoes]} />
        </Campo>
      </div>
    ) : null}
    {visiveis.length ? visiveis.map(([tipo, rotulo]) => {
      const operacional = tiposOperacionais.has(tipo);
      const bloqueado = operacional && !diaOperacional;
      return <article key={tipo} className="flex flex-wrap items-center justify-between gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]"><h2 className="font-bold tracking-[-0.45px] text-[#344b65]">{rotulo}</h2><span className="flex gap-2"><Button variant="outline" disabled={bloqueado} onClick={() => baixarRelatorio(edicao.id, tipo, "csv", operacional ? diaOperacional : dia, turmaAtual || null).catch((motivo) => setErro(mensagemDeErro(motivo)))}>Planilha</Button><Button variant="outline" disabled={bloqueado} onClick={() => baixarRelatorio(edicao.id, tipo, "pdf", operacional ? diaOperacional : dia, turmaAtual || null).catch((motivo) => setErro(mensagemDeErro(motivo)))}>PDF</Button></span></article>;
    }) : <p className="text-sm text-[#526780]">Nenhum relatório foi liberado para esta conta.</p>}
    {turmas.erro ? <Alerta>{turmas.erro}</Alerta> : null}
    {erro && <Alerta>{erro}</Alerta>}
  </div>;
}
