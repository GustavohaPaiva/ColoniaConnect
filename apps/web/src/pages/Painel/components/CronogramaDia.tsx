import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ViewerEdition } from "@colonia/shared";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Button } from "@/components/ui/button";
import { EstadoConsulta } from "@/components/ui/EstadoConsulta";
import { Vazio } from "@/components/ui/Vazio";
import { useRecurso } from "@/hooks/useRecurso";
import { mensagemDeErro } from "@/lib/erros";
import { cn } from "@/lib/utils";
import { atualizarAtividade, criarAtividade, excluirAtividade, obterCronograma } from "../painel.api";
import { ordenarAtividades, rotuloDiaColonia } from "../painel.apresentacao";
import type { AtividadeDia, AtividadeFormulario } from "../painel.types";
import { ModalAtividade } from "./ModalAtividade";

export function CronogramaDia({ edicao, dias, dia, definirDia }: {
  edicao: ViewerEdition;
  dias: string[];
  dia: string;
  definirDia: (dia: string) => void;
}) {
  const podeGerir = edicao.role === "COORDINATION" && !edicao.readOnly;
  const programacao = useRecurso(
    () => dia ? obterCronograma(edicao.id, dia) : Promise.resolve({ activities: [], conflicts: [] }),
    [edicao.id, dia],
  );
  const faixa = useRef<HTMLDivElement>(null);
  const [modal, setModal] = useState<AtividadeDia | null | "nova">(null);
  const [exclusao, setExclusao] = useState<AtividadeDia | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [erroAcao, setErroAcao] = useState("");
  const [aviso, setAviso] = useState("");
  const atividades = ordenarAtividades(programacao.dados?.activities ?? []);
  const rotulo = dia ? rotuloDiaColonia(dia) : null;

  useEffect(() => {
    faixa.current?.querySelector<HTMLElement>("[aria-checked='true']")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [dia, dias]);

  async function salvar(formulario: AtividadeFormulario) {
    if (modal && modal !== "nova") await atualizarAtividade(edicao.id, modal.id, formulario);
    else await criarAtividade(edicao.id, formulario);
    setModal(null);
    setAviso(modal && modal !== "nova" ? "Atividade atualizada." : "Atividade adicionada.");
    setErroAcao("");
    if (formulario.date !== dia) definirDia(formulario.date);
    else programacao.recarregar();
  }

  async function confirmarExclusao() {
    if (!exclusao || excluindo) return;
    setExcluindo(true);
    setErroAcao("");
    try {
      await excluirAtividade(edicao.id, exclusao.id);
      setExclusao(null);
      setModal(null);
      setAviso("Atividade excluída.");
      programacao.recarregar();
    } catch (motivo) {
      setErroAcao(mensagemDeErro(motivo));
    } finally {
      setExcluindo(false);
    }
  }

  return (
    <section className="grid min-w-0 gap-4" aria-labelledby="cronograma-dia-titulo">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 id="cronograma-dia-titulo" className="text-xl font-bold tracking-[-0.04em] text-[#243b56]">Cronograma do dia</h2>
          <p className="mt-1 text-sm text-[#5d738c]">{rotulo ? rotulo.completo : "Os dias acompanham o período da edição."}</p>
        </div>
        {podeGerir && dias.length > 0 ? (
          <Button type="button" className="w-full shrink-0 sm:w-auto" onClick={() => { setErroAcao(""); setModal("nova"); }}>
            <Plus aria-hidden />
            Adicionar atividade
          </Button>
        ) : null}
      </div>
      {dias.length > 0 ? (
        <div ref={faixa} role="radiogroup" aria-label="Dias da colônia" className="flex gap-2 overflow-x-auto pb-1">
          {dias.map((item) => {
            const itemRotulo = rotuloDiaColonia(item);
            const ativo = item === dia;
            return (
              <button
                key={item}
                type="button"
                role="radio"
                aria-checked={ativo}
                aria-label={itemRotulo?.acessivel ?? item}
                className={cn(
                  "shrink-0 rounded-2xl border px-3 py-2 text-center focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none",
                  ativo ? "border-brand bg-[#eaf3fc] text-brand-dark" : "border-[#e2e9f1] bg-white text-[#344b65] hover:border-[#aec8e0]",
                )}
                onClick={() => definirDia(item)}
              >
                <span className="block text-[11px] font-bold tracking-wide">{itemRotulo?.semana}</span>
                <span className="mt-0.5 block text-sm font-semibold">{itemRotulo?.data}</span>
              </button>
            );
          })}
        </div>
      ) : <Vazio>Esta edição não tem dias programados.</Vazio>}
      {erroAcao && !exclusao ? <Alerta>{erroAcao}</Alerta> : null}
      {aviso ? <Aviso>{aviso}</Aviso> : null}
      {dia ? (
        <EstadoConsulta erro={programacao.erro} carregando={programacao.carregando} rotulo="Carregando o cronograma…">
          {!programacao.erro && atividades.length === 0 ? <Vazio>Nenhuma atividade neste dia.</Vazio> : null}
          {!programacao.erro && atividades.length > 0 ? (
            <ol className="relative grid gap-3 border-l border-[#d5e6f6] pl-4 sm:pl-5">
              {atividades.map((atividade) => (
                <li key={atividade.id} className="relative grid gap-2 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-4">
                  <span aria-hidden className="absolute top-[1.15rem] -left-[calc(1rem+0.3125rem)] size-2.5 rounded-full border-2 border-[#f7f9fc] bg-brand sm:-left-[calc(1.25rem+0.3125rem)]" />
                  <div className="sm:pt-3 sm:text-right">
                    <time className="block text-sm font-bold tracking-tight text-brand" dateTime={`${atividade.date}T${atividade.startTime}`}>{atividade.startTime}</time>
                    {atividade.endTime ? <span className="mt-0.5 block text-xs font-medium text-[#8a99ac]">{atividade.endTime}</span> : null}
                  </div>
                  <article className="min-w-0 rounded-[18px] border border-[#e2e9f1] bg-white px-4 py-3 shadow-[0_2px_3px_#18324b05]">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="min-w-0 text-base font-semibold break-words text-[#243b56]">{atividade.title}</h3>
                      {podeGerir ? (
                        <div className="flex shrink-0">
                          <Button type="button" variant="ghost" className="size-11 px-0" aria-label={`Editar ${atividade.title}`} onClick={() => { setErroAcao(""); setModal(atividade); }}>
                            <Pencil aria-hidden />
                          </Button>
                          <Button type="button" variant="ghost" className="size-11 px-0 text-feedback-error" aria-label={`Excluir ${atividade.title}`} onClick={() => { setErroAcao(""); setExclusao(atividade); }}>
                            <Trash2 aria-hidden />
                          </Button>
                        </div>
                      ) : null}
                    </div>
                    {atividade.notes ? <p className="mt-1 text-sm leading-relaxed break-words whitespace-pre-wrap text-[#5d738c]">{atividade.notes}</p> : null}
                  </article>
                </li>
              ))}
            </ol>
          ) : null}
        </EstadoConsulta>
      ) : null}
      {modal !== null ? (
        <ModalAtividade
          dias={dias}
          dia={dia}
          atividade={modal === "nova" ? null : modal}
          aoFechar={() => { if (!excluindo) setModal(null); }}
          aoSalvar={salvar}
        />
      ) : null}
      {exclusao ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#162b4666] p-3 sm:items-center" onMouseDown={() => { if (!excluindo) setExclusao(null); }}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="excluir-atividade" className="grid w-full max-w-md gap-3 rounded-[24px] border border-[#ead7a4] bg-white p-5 shadow-[0_24px_60px_#18324b33]" onMouseDown={(evento) => evento.stopPropagation()}>
            <h2 id="excluir-atividade" className="text-lg font-bold text-[#243b56]">Excluir esta atividade?</h2>
            <p className="text-sm leading-relaxed text-[#526780]">{exclusao.title} sai do cronograma desta edição.</p>
            {erroAcao ? <Alerta>{erroAcao}</Alerta> : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setExclusao(null)} disabled={excluindo}>Cancelar</Button>
              <Button type="button" variant="danger" className="w-full sm:w-auto" loading={excluindo} onClick={confirmarExclusao}>Excluir</Button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
