import { useState } from "react";
import { operationalDayForModules, operationalEditionDays, type ViewerEdition } from "@colonia/shared";
import { EstadoConsulta } from "@/components/ui/EstadoConsulta";
import { Vazio } from "@/components/ui/Vazio";
import { useRecurso } from "@/hooks/useRecurso";
import { podeEncerrarChamada, podeMarcarChamada, podeReabrirChamada, resumirChamadas } from "../chamada.apresentacao";
import { encerrarChamada, listarChamadas, marcarChamada, reabrirChamada } from "../chamada.api";
import { DetalheChamadaTurma } from "./DetalheChamadaTurma";
import { GradeIndicadores } from "./GradeIndicadores";
import { LinhaChamadaTurma } from "./LinhaChamadaTurma";
import { SeletorDiaChamada } from "./SeletorDiaChamada";

export function ChamadaDaTurma({ edicao, turmaId, dia, definirDia }: {
  edicao: ViewerEdition;
  turmaId: string;
  dia: string;
  definirDia: (dia: string) => void;
}) {
  const [aberta, setAberta] = useState(false);
  const [retomarFoco, setRetomarFoco] = useState(false);
  const diasOperacionais = operationalEditionDays(edicao.operatingDays);
  const diaOperacional = operationalDayForModules(edicao.operatingDays, dia);
  const consulta = useRecurso(
    () => diaOperacional ? listarChamadas(edicao.id, diaOperacional) : Promise.resolve({ date: "", calls: [], visitors: null }),
    [edicao.id, diaOperacional],
  );
  const chamada = consulta.dados?.calls.find((item) => item.id === turmaId) ?? null;
  const resumo = chamada ? resumirChamadas([chamada]) : null;
  const podeRegistrar = podeMarcarChamada(edicao.permissions, edicao.readOnly, edicao.operatingDays, diaOperacional);
  const podeEncerrar = podeEncerrarChamada(edicao.permissions, edicao.readOnly, edicao.operatingDays, diaOperacional);
  const podeReabrir = podeReabrirChamada(edicao.permissions, edicao.readOnly, edicao.operatingDays, diaOperacional);
  const valor = (numero: number) => consulta.carregando && !consulta.dados ? "…" : String(numero);

  return (
    <section className="grid gap-3" aria-labelledby="chamada-turma-titulo">
      <h2 id="chamada-turma-titulo" className="text-sm font-bold tracking-[-0.2px] text-[#243b56]">Chamada do dia</h2>
      <SeletorDiaChamada diasOficiais={diasOperacionais} dia={diaOperacional} aoMudar={definirDia} />
      <EstadoConsulta erro={consulta.erro} carregando={consulta.carregando && !consulta.dados} rotulo="Carregando a chamada da turma…">
        {resumo ? (
          <GradeIndicadores itens={[
            { rotulo: "Crianças presentes", valor: valor(resumo.presentes) },
            { rotulo: "Crianças ausentes", valor: valor(resumo.ausentes) },
            { rotulo: "Crianças sem marcação", valor: valor(resumo.semMarcacao) },
          ]} />
        ) : null}
        {consulta.dados && !chamada ? <Vazio>A chamada desta turma não está disponível para o seu acesso.</Vazio> : null}
        {chamada && aberta ? (
          <DetalheChamadaTurma
            chamada={chamada}
            rotuloVoltar="Minimizar chamada"
            aoFechar={() => {
              setRetomarFoco(true);
              setAberta(false);
            }}
            podeRegistrar={podeRegistrar}
            podeEncerrar={podeEncerrar}
            podeReabrir={podeReabrir}
            aoMarcar={(enrollmentId, status) => marcarChamada(edicao.id, chamada.id, diaOperacional, enrollmentId, status).then(() => consulta.recarregar())}
            aoEncerrar={() => encerrarChamada(edicao.id, chamada.id, diaOperacional).then(() => consulta.recarregar())}
            aoReabrir={(justificativa) => reabrirChamada(edicao.id, chamada.id, diaOperacional, justificativa).then(() => consulta.recarregar())}
          />
        ) : null}
        {chamada && !aberta ? <LinhaChamadaTurma chamada={chamada} focar={retomarFoco} aoAbrir={() => { setRetomarFoco(false); setAberta(true); }} /> : null}
      </EstadoConsulta>
    </section>
  );
}
