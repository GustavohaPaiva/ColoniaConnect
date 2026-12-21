import { useState } from "react";
import { operationalDayForModules, operationalEditionDays } from "@colonia/shared";
import { Alerta } from "@/components/ui/Alerta";
import { EstadoConsulta } from "@/components/ui/EstadoConsulta";
import { Vazio } from "@/components/ui/Vazio";
import { useRecurso } from "@/hooks/useRecurso";
import type { PropriedadesPagina } from "@/types/pagina";
import {
  diaPermiteRegistro,
  podeAcompanharCriancas,
  podeAcompanharEquipe,
  podeEncerrarChamada,
  podeMarcarChamada,
  podeMarcarEquipe,
  podeReabrirChamada,
  podeRegistrarVisitantes,
  resumirChamadas,
  resumirEquipe,
  semTurmaVinculada,
} from "./chamada.apresentacao";
import { encerrarChamada, listarChamadas, listarEquipeDia, marcarChamada, marcarEquipe, reabrirChamada, salvarVisitantes } from "./chamada.api";
import type { RespostaChamadas, RespostaEquipe } from "./chamada.types";
import { CartaoApresentacao } from "./components/CartaoApresentacao";
import { ChamadaEquipe } from "./components/ChamadaEquipe";
import { DetalheChamadaTurma } from "./components/DetalheChamadaTurma";
import { LinhaChamadaTurma } from "./components/LinhaChamadaTurma";
import { GradeIndicadores } from "./components/GradeIndicadores";
import { RegistroVisitantes } from "./components/RegistroVisitantes";
import { SeletorDiaChamada } from "./components/SeletorDiaChamada";

const semChamadas: RespostaChamadas = { date: "", calls: [], visitors: null };
const semEquipe: RespostaEquipe = { date: "", present: 0, unmarked: 0, people: [] };

export function Chamada({ edicao, dia, definirDia }: PropriedadesPagina) {
  const diasOperacionais = operationalEditionDays(edicao.operatingDays);
  const diaOperacional = operationalDayForModules(edicao.operatingDays, dia);
  const veCriancas = podeAcompanharCriancas(edicao.permissions);
  const veEquipe = podeAcompanharEquipe(edicao.permissions);
  const chamadas = useRecurso(
    () => diaOperacional && veCriancas ? listarChamadas(edicao.id, diaOperacional) : Promise.resolve({ ...semChamadas, date: diaOperacional }),
    [edicao.id, diaOperacional, veCriancas],
  );
  const equipe = useRecurso(
    () => diaOperacional && veEquipe ? listarEquipeDia(edicao.id, diaOperacional) : Promise.resolve({ ...semEquipe, date: diaOperacional }),
    [edicao.id, diaOperacional, veEquipe],
  );
  const lista = chamadas.dados?.calls ?? [];
  const resumo = chamadas.dados ? resumirChamadas(lista) : null;
  const pessoas = equipe.dados?.people ?? [];
  const resumoEquipe = equipe.dados ? resumirEquipe(pessoas) : null;
  const [turmaAberta, setTurmaAberta] = useState<string | null>(null);
  const [linhaEmFoco, setLinhaEmFoco] = useState<string | null>(null);
  const chamadaAberta = lista.find((chamada) => chamada.id === turmaAberta) ?? null;
  const podeRegistrar = podeMarcarChamada(edicao.permissions, edicao.readOnly, edicao.operatingDays, diaOperacional);
  const podeEncerrar = podeEncerrarChamada(edicao.permissions, edicao.readOnly, edicao.operatingDays, diaOperacional);
  const podeReabrir = podeReabrirChamada(edicao.permissions, edicao.readOnly, edicao.operatingDays, diaOperacional);
  const podeEquipe = podeMarcarEquipe(edicao.permissions, edicao.readOnly, edicao.operatingDays, diaOperacional);
  const carregandoChamadas = chamadas.carregando && !chamadas.dados;
  const carregandoEquipe = equipe.carregando && !equipe.dados;
  const carregandoDestaque = veCriancas ? carregandoChamadas : carregandoEquipe;

  return (
    <div className="grid gap-4">
      <CartaoApresentacao papel={edicao.role} veCriancas={veCriancas} carregando={carregandoDestaque} resumo={resumo} presentesEquipe={resumoEquipe?.presentes ?? null} />
      <SeletorDiaChamada diasOficiais={diasOperacionais} dia={diaOperacional} aoMudar={definirDia} />
      {veCriancas ? (
        <EstadoConsulta erro={chamadas.erro} carregando={carregandoChamadas} rotulo="Carregando as chamadas…">
          {resumo ? (
            <div className="grid gap-4">
              <GradeIndicadores itens={[
                { rotulo: "Turmas encerradas", valor: String(resumo.encerradas) },
                { rotulo: "Turmas pendentes", valor: String(resumo.pendentes) },
                { rotulo: "Crianças presentes", valor: String(resumo.presentes) },
                { rotulo: "Crianças ausentes", valor: String(resumo.ausentes) },
                { rotulo: "Crianças sem marcação", valor: String(resumo.semMarcacao) },
              ]} />
              {resumo.inconsistentes > 0 ? (
                <Alerta>
                  {resumo.inconsistentes === 1
                    ? "Uma turma está com a chamada encerrada e uma matrícula confirmada depois. A chamada permanece fechada até a reabertura."
                    : `${resumo.inconsistentes} turmas estão com a chamada encerrada e matrícula confirmada depois. As chamadas permanecem fechadas até a reabertura.`}
                </Alerta>
              ) : null}
              {chamadaAberta ? (
                <DetalheChamadaTurma
                  chamada={chamadaAberta}
                  rotuloVoltar="Voltar às chamadas"
                  aoFechar={() => {
                    setLinhaEmFoco(chamadaAberta.id);
                    setTurmaAberta(null);
                  }}
                  podeRegistrar={podeRegistrar}
                  podeEncerrar={podeEncerrar}
                  podeReabrir={podeReabrir}
                  aoMarcar={(enrollmentId, status) => marcarChamada(edicao.id, chamadaAberta.id, diaOperacional, enrollmentId, status).then(() => { chamadas.recarregar(); })}
                  aoEncerrar={() => encerrarChamada(edicao.id, chamadaAberta.id, diaOperacional).then(() => { chamadas.recarregar(); })}
                  aoReabrir={(justificativa) => reabrirChamada(edicao.id, chamadaAberta.id, diaOperacional, justificativa).then(() => { chamadas.recarregar(); })}
                />
              ) : lista.length ? (
                <div className="grid gap-2">
                  {lista.map((chamada) => (
                    <LinhaChamadaTurma key={chamada.id} chamada={chamada} focar={linhaEmFoco === chamada.id} aoAbrir={() => { setLinhaEmFoco(null); setTurmaAberta(chamada.id); }} />
                  ))}
                </div>
              ) : semTurmaVinculada(edicao.role, edicao.classroomId) ? (
                <Vazio>Nenhuma turma está vinculada à sua conta. As chamadas das outras turmas não são exibidas.</Vazio>
              ) : <Vazio>Nenhuma turma para chamar neste dia.</Vazio>}
            </div>
          ) : null}
        </EstadoConsulta>
      ) : null}
      {veEquipe ? (
        <EstadoConsulta erro={equipe.erro} carregando={carregandoEquipe} rotulo="Carregando a equipe…">
          {equipe.dados ? (
            <ChamadaEquipe
              papel={edicao.role}
              pessoas={pessoas}
              podeRegistrar={podeEquipe}
              aoMarcar={(volunteerId, status) => marcarEquipe(edicao.id, diaOperacional, volunteerId, status).then(() => { equipe.recarregar(); })}
            />
          ) : null}
        </EstadoConsulta>
      ) : null}
      {podeRegistrarVisitantes(edicao.permissions) ? (
        <RegistroVisitantes
          quantidadeAtual={chamadas.dados?.visitors ?? null}
          podeSalvar={podeRegistrarVisitantes(edicao.permissions) && !edicao.readOnly && diaPermiteRegistro(edicao.operatingDays, diaOperacional)}
          aoSalvar={(quantidade) => salvarVisitantes(edicao.id, diaOperacional, quantidade).then(() => { chamadas.recarregar(); })}
        />
      ) : null}
    </div>
  );
}
