import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { ViewerEdition } from "@colonia/shared";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Button } from "@/components/ui/button";
import { EstadoConsulta } from "@/components/ui/EstadoConsulta";
import { Vazio } from "@/components/ui/Vazio";
import { useRecurso } from "@/hooks/useRecurso";
import { mensagemDeErro } from "@/lib/erros";
import { cn } from "@/lib/utils";
import { permite } from "@/lib/permissoes";
import {
  atualizarAtividade,
  criarAtividade,
  excluirAtividade,
  obterCronograma,
} from "../painel.api";
import {
  ordenarAtividades,
  relogioColonia,
  rotuloDiaColonia,
  situacaoAtividade,
  type SituacaoAtividade,
} from "../painel.apresentacao";
import type { AtividadeDia, AtividadeFormulario } from "../painel.types";
import { ModalAtividade } from "./ModalAtividade";

const rotuloSituacao: Record<SituacaoAtividade, string> = {
  andamento: "Agora",
  futura: "A seguir",
};

export function CronogramaDia({
  edicao,
  dias,
  dia,
  definirDia,
}: {
  edicao: ViewerEdition;
  dias: string[];
  dia: string;
  definirDia: (dia: string) => void;
}) {
  const podeGerir = (permite(edicao, "schedule:create") || permite(edicao, "schedule:edit") || permite(edicao, "schedule:delete")) && !edicao.readOnly;
  const programacao = useRecurso(async () => {
    const resposta = dia
      ? await obterCronograma(edicao.id, dia)
      : { activities: [], conflicts: [] };
    return { ...resposta, edicaoId: edicao.id, dia };
  }, [edicao.id, dia]);
  const [modal, setModal] = useState<AtividadeDia | null | "nova">(null);
  const [exclusao, setExclusao] = useState<AtividadeDia | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [erroAcao, setErroAcao] = useState("");
  const [aviso, setAviso] = useState("");
  const [removidas, setRemovidas] = useState<string[]>([]);
  const [momento, setMomento] = useState(relogioColonia);
  const manterAviso = useRef(false);
  const pacote =
    programacao.dados?.edicaoId === edicao.id && programacao.dados.dia === dia
      ? programacao.dados
      : null;
  const atividades = ordenarAtividades(
    (pacote?.activities ?? []).filter(
      (item) => item.date === dia && !removidas.includes(item.id),
    ),
  );
  const rotulo = dia ? rotuloDiaColonia(dia) : null;

  useEffect(() => {
    if (manterAviso.current) {
      manterAviso.current = false;
      return;
    }
    setAviso("");
    setErroAcao("");
  }, [dia, edicao.id]);

  useEffect(() => {
    const id = window.setInterval(() => setMomento(relogioColonia()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!programacao.carregando && !programacao.erro)
      setRemovidas((atual) => (atual.length ? [] : atual));
  }, [programacao.carregando, programacao.erro]);

  async function salvar(formulario: AtividadeFormulario) {
    if (modal && modal !== "nova")
      await atualizarAtividade(edicao.id, modal.id, formulario);
    else await criarAtividade(edicao.id, formulario);
    setModal(null);
    setAviso(
      modal && modal !== "nova"
        ? "Atividade atualizada."
        : "Atividade adicionada.",
    );
    setErroAcao("");
    if (formulario.date !== dia && dias.includes(formulario.date)) {
      manterAviso.current = true;
      definirDia(formulario.date);
    } else programacao.recarregar();
  }

  async function confirmarExclusao() {
    if (!exclusao || excluindo) return;
    if (!podeGerir) {
      setErroAcao("Acesso indisponível.");
      return;
    }
    const atividadeId = exclusao.id;
    setExcluindo(true);
    setErroAcao("");
    try {
      await excluirAtividade(edicao.id, atividadeId);
      setRemovidas((atual) =>
        atual.includes(atividadeId) ? atual : [...atual, atividadeId],
      );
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
  /*
  function Secao({
    icone,
    titulo,
    children,
  }: {
    icone: ReactNode;
    titulo: string;
    children: ReactNode;
  }) {
    return (
        <div className="mb-4 flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand">
            {icone}
          </span>
          <h2 className="text-sm font-bold tracking-[-0.2px] text-[#243b56]">
            {titulo}
          </h2>
        </div>
        {children}
      </section>
    );
  }
*/
  return (
    <section
      className="rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5"
      aria-labelledby="cronograma-dia-titulo"
    >
      <div className="mb-4 flex justify-between">
        <div className="min-w-0">
          <h2
            id="cronograma-dia-titulo"
            className="text-2xl font-bold tracking-[-0.04em] text-[#243b56]"
          >
            Cronograma do dia
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#5d738c]">
            {rotulo
              ? rotulo.completo
              : "Cadastre os dias oficiais da edição para acompanhar as atividades."}
          </p>
        </div>
        {podeGerir && dias.length > 0 ? (
          <Button
            type="button"
            className="w-full shrink-0 sm:w-auto"
            onClick={() => {
              setErroAcao("");
              setModal("nova");
            }}
          >
            <Plus aria-hidden />
            Adicionar atividade
          </Button>
        ) : null}
      </div>
      {erroAcao && !exclusao ? <Alerta>{erroAcao}</Alerta> : null}
      {aviso ? <Aviso>{aviso}</Aviso> : null}
      {dia ? (
        <EstadoConsulta
          erro={programacao.erro}
          carregando={!programacao.erro && pacote === null}
          rotulo="Carregando o cronograma…"
        >
          {!programacao.erro && atividades.length === 0 ? (
            <Vazio>Nenhuma atividade neste dia.</Vazio>
          ) : null}
          {atividades.length > 0 ? (
            <ol className="grid min-w-0 gap-3">
              {atividades.map((atividade) => (
                <CartaoAtividade
                  key={atividade.id}
                  atividade={atividade}
                  situacao={situacaoAtividade(atividade, momento)}
                  podeGerir={podeGerir}
                  aoEditar={() => {
                    setErroAcao("");
                    setModal(atividade);
                  }}
                  aoExcluir={() => {
                    setErroAcao("");
                    setExclusao(atividade);
                  }}
                />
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
          aoFechar={() => {
            if (!excluindo) setModal(null);
          }}
          aoSalvar={salvar}
        />
      ) : null}
      {exclusao ? (
        <ConfirmacaoExclusao
          atividade={exclusao}
          excluindo={excluindo}
          erro={erroAcao}
          aoCancelar={() => {
            if (!excluindo) setExclusao(null);
          }}
          aoConfirmar={confirmarExclusao}
        />
      ) : null}
    </section>
  );
}

function CartaoAtividade({
  atividade,
  situacao,
  podeGerir,
  aoEditar,
  aoExcluir,
}: {
  atividade: AtividadeDia;
  situacao: SituacaoAtividade | null;
  podeGerir: boolean;
  aoEditar: () => void;
  aoExcluir: () => void;
}) {
  const emAndamento = situacao === "andamento";
  return (
    <li className="min-w-0">
      <article
        aria-current={emAndamento ? "true" : undefined}
        className={cn(
          "relative z-0 flex min-w-0 overflow-visible rounded-2xl border bg-white shadow-[0_1px_2px_#18324b0a] hover:z-10 focus-within:z-10",
          emAndamento ? "border-[#9dc4ea]" : "border-[#e2e9f1]",
        )}
      >
        <div
          className={cn(
            "flex w-[5.5rem] shrink-0 flex-col items-center justify-center gap-1 border-r px-2 py-4 sm:w-28",
            emAndamento
              ? "border-[#d6e6f6] bg-[#f3f8fd]"
              : "border-[#e8eef5] bg-[#f8fbfe]",
          )}
        >
          <time
            className="text-lg leading-none font-bold tracking-tight text-brand tabular-nums sm:text-xl"
            dateTime={`${atividade.date}T${atividade.startTime}`}
          >
            {atividade.startTime}
          </time>
          <span className="h-3 w-px bg-[#c5d4e4]" aria-hidden />
          {atividade.endTime ? (
            <time
              className="text-sm font-semibold text-[#5d738c] tabular-nums"
              dateTime={`${atividade.date}T${atividade.endTime}`}
            >
              {atividade.endTime}
            </time>
          ) : (
            <span className="text-center text-[11px] leading-tight font-semibold text-[#8aa0b8]">
              Sem término
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-1 items-start gap-2 px-3.5 py-3.5 sm:px-4">
          <div className="min-w-0 flex-1">
            {situacao ? (
              <span
                className={cn(
                  "mb-1.5 inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide",
                  emAndamento
                    ? "bg-[#1c5490] text-white"
                    : "bg-[#eaf3fc] text-brand-dark",
                )}
              >
                {rotuloSituacao[situacao]}
              </span>
            ) : null}
            <h3 className="text-base leading-snug font-bold tracking-[-0.02em] break-words text-[#243b56] sm:text-[17px]">
              {atividade.title}
            </h3>
            {atividade.notes ? (
              <p className="mt-1.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-[#5d738c]">
                {atividade.notes}
              </p>
            ) : null}
          </div>
          {podeGerir ? (
            <div className="flex shrink-0 gap-0.5">
              <AcaoCronograma
                rotulo="Editar"
                descricao={`Editar ${atividade.title}`}
                className="text-[#5d738c] hover:bg-[#eaf3fc] hover:text-brand"
                onClick={aoEditar}
              >
                <Pencil aria-hidden className="size-3.5" />
              </AcaoCronograma>
              <AcaoCronograma
                rotulo="Excluir"
                descricao={`Excluir ${atividade.title}`}
                className="text-[#8a6270] hover:bg-[#f8eef0] hover:text-feedback-error"
                onClick={aoExcluir}
              >
                <Trash2 aria-hidden className="size-3.5" />
              </AcaoCronograma>
            </div>
          ) : null}
        </div>
      </article>
    </li>
  );
}

function AcaoCronograma({
  rotulo,
  descricao,
  className,
  children,
  onClick,
}: {
  rotulo: string;
  descricao: string;
  className: string;
  children: ReactNode;
  onClick: () => void;
}) {
  const dicaId = useId();
  return (
    <button
      type="button"
      aria-label={descricao}
      aria-describedby={dicaId}
      onClick={onClick}
      className={cn(
        "group/acao relative grid size-8 place-items-center rounded-lg focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none",
        className,
      )}
    >
      {children}
      <span
        id={dicaId}
        role="tooltip"
        className="pointer-events-none absolute right-0 bottom-[calc(100%+6px)] z-20 rounded-md bg-[#243b56] px-2 py-1 text-[11px] font-semibold whitespace-nowrap text-white opacity-0 shadow-sm group-hover/acao:opacity-100 group-focus-visible/acao:opacity-100"
      >
        {rotulo}
      </span>
    </button>
  );
}

function ConfirmacaoExclusao({
  atividade,
  excluindo,
  erro,
  aoCancelar,
  aoConfirmar,
}: {
  atividade: AtividadeDia;
  excluindo: boolean;
  erro: string;
  aoCancelar: () => void;
  aoConfirmar: () => void;
}) {
  const dialogo = useRef<HTMLDivElement>(null);
  const cancelar = useRef(aoCancelar);
  const ocupado = useRef(excluindo);
  cancelar.current = aoCancelar;
  ocupado.current = excluindo;

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    dialogo.current?.querySelector<HTMLElement>("button")?.focus();
    const aoEscapar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape" && !ocupado.current) cancelar.current();
    };
    document.addEventListener("keydown", aoEscapar);
    return () => {
      document.removeEventListener("keydown", aoEscapar);
      anterior?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-[#162b4666] p-3 sm:items-center"
      onMouseDown={() => {
        if (!excluindo) aoCancelar();
      }}
    >
      <div
        ref={dialogo}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="excluir-atividade"
        aria-describedby="excluir-atividade-descricao"
        className="grid w-full max-w-md gap-4 rounded-[24px] border border-[#ead7a4] bg-white p-5 shadow-[0_24px_60px_#18324b33] sm:p-6"
        onMouseDown={(evento) => evento.stopPropagation()}
      >
        <div>
          <h2
            id="excluir-atividade"
            className="text-lg font-bold tracking-[-0.02em] text-[#243b56]"
          >
            Excluir esta atividade?
          </h2>
          <p
            id="excluir-atividade-descricao"
            className="mt-2 text-sm leading-relaxed text-[#526780]"
          >
            <strong className="font-semibold text-[#243b56]">
              {atividade.title}
            </strong>
            {` (${atividade.endTime ? `${atividade.startTime}–${atividade.endTime}` : atividade.startTime}) sai do cronograma desta edição.`}
          </p>
        </div>
        {erro ? <Alerta>{erro}</Alerta> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto"
            onClick={aoCancelar}
            disabled={excluindo}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            className="w-full sm:w-auto"
            loading={excluindo}
            onClick={aoConfirmar}
          >
            Excluir
          </Button>
        </div>
      </div>
    </div>
  );
}
