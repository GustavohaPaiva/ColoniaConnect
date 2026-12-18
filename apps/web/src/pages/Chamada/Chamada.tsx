import { useState } from "react";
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
  const veCriancas = podeAcompanharCriancas(edicao.permissions);
  const veEquipe = podeAcompanharEquipe(edicao.permissions);
  const chamadas = useRecurso(
    () => veCriancas ? listarChamadas(edicao.id, dia) : Promise.resolve({ ...semChamadas, date: dia }),
    [edicao.id, dia, veCriancas],
  );
  const equipe = useRecurso(
    () => veEquipe ? listarEquipeDia(edicao.id, dia) : Promise.resolve({ ...semEquipe, date: dia }),
    [edicao.id, dia, veEquipe],
  );
  const lista = chamadas.dados?.calls ?? [];
  const resumo = chamadas.dados ? resumirChamadas(lista) : null;
  const pessoas = equipe.dados?.people ?? [];
  const resumoEquipe = equipe.dados ? resumirEquipe(pessoas) : null;
  const [turmaAberta, setTurmaAberta] = useState<string | null>(null);
  const [linhaEmFoco, setLinhaEmFoco] = useState<string | null>(null);
  const chamadaAberta = lista.find((chamada) => chamada.id === turmaAberta) ?? null;
  const podeRegistrar = podeMarcarChamada(edicao.permissions, edicao.readOnly, edicao.operatingDays, dia);
  const podeEncerrar = podeEncerrarChamada(edicao.permissions, edicao.readOnly, edicao.operatingDays, dia);
  const podeReabrir = podeReabrirChamada(edicao.permissions, edicao.readOnly, edicao.operatingDays, dia);
  const podeEquipe = podeMarcarEquipe(edicao.permissions, edicao.readOnly, edicao.operatingDays, dia);
  const carregandoChamadas = chamadas.carregando && !chamadas.dados;
  const carregandoEquipe = equipe.carregando && !equipe.dados;
  const carregandoDestaque = veCriancas ? carregandoChamadas : carregandoEquipe;

  return (
    <div className="grid gap-4">
      <CartaoApresentacao papel={edicao.role} veCriancas={veCriancas} carregando={carregandoDestaque} resumo={resumo} presentesEquipe={resumoEquipe?.presentes ?? null} />
      <SeletorDiaChamada diasOficiais={edicao.operatingDays} dia={dia} aoMudar={definirDia} />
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
                  aoMarcar={(enrollmentId, status) => marcarChamada(edicao.id, chamadaAberta.id, dia, enrollmentId, status).then(() => { chamadas.recarregar(); })}
                  aoEncerrar={() => encerrarChamada(edicao.id, chamadaAberta.id, dia).then(() => { chamadas.recarregar(); })}
                  aoReabrir={(justificativa) => reabrirChamada(edicao.id, chamadaAberta.id, dia, justificativa).then(() => { chamadas.recarregar(); })}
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
              aoMarcar={(volunteerId, status) => marcarEquipe(edicao.id, dia, volunteerId, status).then(() => { equipe.recarregar(); })}
            />
          ) : null}
        </EstadoConsulta>
      ) : null}
      {podeRegistrarVisitantes(edicao.permissions) ? (
        <RegistroVisitantes
          quantidadeAtual={chamadas.dados?.visitors ?? null}
          podeSalvar={podeRegistrarVisitantes(edicao.permissions) && !edicao.readOnly && diaPermiteRegistro(edicao.operatingDays, dia)}
          aoSalvar={(quantidade) => salvarVisitantes(edicao.id, dia, quantidade).then(() => { chamadas.recarregar(); })}
        />
      ) : null}
    </div>
  );
}
