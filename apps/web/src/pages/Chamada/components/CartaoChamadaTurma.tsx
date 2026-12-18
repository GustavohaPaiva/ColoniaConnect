import { useState } from "react";
import { School } from "lucide-react";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/Campo";
import { Entrada } from "@/components/ui/Entrada";
import { Vazio } from "@/components/ui/Vazio";
import { mensagemDeErro } from "@/lib/erros";
import { enviarFormulario } from "@/lib/formulario";
import { rotuloEvento, situacaoChamada } from "../chamada.apresentacao";
import type { ChamadaTurma, StatusPresenca } from "../chamada.types";
import { SeloSituacao } from "./SeloSituacao";

function horario(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return "";
  return data.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export function CartaoChamadaTurma({ chamada, podeRegistrar, podeEncerrar, podeReabrir, aoMarcar, aoEncerrar, aoReabrir }: {
  chamada: ChamadaTurma;
  podeRegistrar: boolean;
  podeEncerrar: boolean;
  podeReabrir: boolean;
  aoMarcar: (enrollmentId: string, status: Exclude<StatusPresenca, null>) => Promise<void>;
  aoEncerrar: () => Promise<void>;
  aoReabrir: (justificativa: string) => Promise<void>;
}) {
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [justificativa, setJustificativa] = useState("");
  const situacao = situacaoChamada(chamada);
  const podeMarcar = podeRegistrar && !chamada.closed;
  const justificativaValida = justificativa.trim().length >= 10;

  async function executar(acao: () => Promise<void>, sucesso: string) {
    setErro("");
    setAviso("");
    setOcupado(true);
    try {
      await acao();
      setAviso(sucesso);
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5" aria-labelledby={`chamada-${chamada.id}`}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf1f6] pb-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand" aria-hidden>
            <School className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 id={`chamada-${chamada.id}`} className="text-lg font-bold tracking-[-0.03em] text-[#243b56]">{chamada.name}</h2>
            <p className="mt-1 text-sm text-[#5d738c]">{chamada.present} presentes · {chamada.absent} ausentes · {chamada.unmarked} sem marcação</p>
          </div>
        </div>
        <SeloSituacao chamada={chamada} />
      </header>
      {erro ? <div className="mt-4"><Alerta>{erro}</Alerta></div> : null}
      {aviso ? <div className="mt-4"><Aviso>{aviso}</Aviso></div> : null}
      {situacao === "inconsistente" ? (
        <div className="mt-4">
          <Alerta>Esta chamada foi encerrada e uma matrícula foi confirmada depois. As presenças já registradas permanecem. Reabra com justificativa para incluir a nova criança. Nada é alterado automaticamente.</Alerta>
        </div>
      ) : null}
      {chamada.children.length ? (
        <ul className="mt-2 divide-y divide-[#edf1f6]">
          {chamada.children.map((crianca) => (
            <li key={crianca.enrollmentId} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="min-w-0 text-sm font-semibold break-words text-[#243b56]">{crianca.name}</span>
              <span className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant={crianca.status === "PRESENT" ? "default" : "outline"}
                  className="h-9 min-h-9 px-3"
                  aria-pressed={crianca.status === "PRESENT"}
                  disabled={!podeMarcar || ocupado}
                  onClick={() => {
                    if (crianca.status === "PRESENT") return;
                    void executar(() => aoMarcar(crianca.enrollmentId, "PRESENT"), "Presença registrada.");
                  }}
                >
                  Presente
                </Button>
                <Button
                  type="button"
                  variant={crianca.status === "ABSENT" ? "default" : "outline"}
                  className="h-9 min-h-9 px-3"
                  aria-pressed={crianca.status === "ABSENT"}
                  disabled={!podeMarcar || ocupado}
                  onClick={() => {
                    if (crianca.status === "ABSENT") return;
                    void executar(() => aoMarcar(crianca.enrollmentId, "ABSENT"), "Ausência registrada.");
                  }}
                >
                  Ausente
                </Button>
              </span>
            </li>
          ))}
        </ul>
      ) : <div className="mt-4"><Vazio>Nenhuma criança confirmada nesta turma.</Vazio></div>}
      {(podeMarcar || (podeEncerrar && !chamada.closed)) && chamada.children.length > 0 ? (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-[#5d738c]">{chamada.complete ? "Todas as crianças confirmadas estão marcadas." : "Marque presença ou ausência de cada criança para encerrar."}</p>
          {podeEncerrar ? <Button type="button" disabled={!chamada.complete || ocupado} onClick={() => void executar(aoEncerrar, "Chamada encerrada.")}>Encerrar chamada</Button> : null}
        </div>
      ) : null}
      {chamada.closed && podeReabrir ? (
        <form className="mt-4 grid gap-3 border-t border-[#edf1f6] pt-4" onSubmit={(evento) => enviarFormulario(evento, async () => {
          if (!justificativaValida) throw new Error("A justificativa precisa ter pelo menos 10 caracteres.");
          await aoReabrir(justificativa.trim());
          setJustificativa("");
        }, setErro, setAviso, "Chamada reaberta.", setOcupado)}>
          <Campo rotulo="Justificativa da reabertura">
            <Entrada value={justificativa} onChange={(evento) => setJustificativa(evento.target.value)} aria-describedby={`reabrir-${chamada.id}`} />
          </Campo>
          <p id={`reabrir-${chamada.id}`} className="text-xs text-[#6d8298]">Mínimo de 10 caracteres. A reabertura fica registrada no histórico.</p>
          <Button type="submit" loading={ocupado} disabled={!justificativaValida}>Reabrir chamada</Button>
        </form>
      ) : null}
      {chamada.events.length ? (
        <ol className="mt-4 grid gap-2 border-t border-[#edf1f6] pt-4">
          {chamada.events.map((evento, indice) => (
            <li key={`${evento.action}-${evento.at}-${indice}`} className="text-sm text-[#526780]">
              <span className="font-semibold text-[#243b56]">{rotuloEvento(evento.action)}</span>
              {evento.actor ? ` · ${evento.actor}` : ""}
              {horario(evento.at) ? ` · ${horario(evento.at)}` : ""}
              {evento.justification ? <span className="mt-1 block text-[#243b56]">{evento.justification}</span> : null}
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
