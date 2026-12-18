import type { PresentationAssignmentInput, PresentationKind, ViewerEdition } from "@colonia/shared";
import { prayerMomentLabels, presentationKindLabels } from "@colonia/shared";
import { Drama, HandHeart, Music, Pencil, Plus, Trash2, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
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
  atualizarAtribuicao,
  criarAtribuicao,
  excluirAtribuicao,
  listarAtribuicoes,
  listarTurmasPainel,
} from "../painel.api";
import { atribuicoesDoDia, momentosOracaoDoDia, rotuloDiaColonia } from "../painel.apresentacao";
import type { AtribuicaoApresentacao } from "../painel.types";
import { ModalAtribuicao } from "./ModalAtribuicao";

const secoes: Array<{ kind: PresentationKind; titulo: string; descricao: string; vazio: string; icone: LucideIcon }> = [
  { kind: "MUSIC", titulo: "Música", descricao: "Turma responsável pela apresentação musical deste dia.", vazio: "Nenhuma turma responsável neste dia.", icone: Music },
  { kind: "THEATER", titulo: "Teatro", descricao: "Responsáveis pela apresentação teatral deste dia.", vazio: "Nenhum responsável pelo teatro neste dia.", icone: Drama },
  { kind: "PRAYER", titulo: "Orações", descricao: "Os quatro momentos deste dia e quem conduz cada oração.", vazio: "Nenhuma oração neste dia.", icone: HandHeart },
];

function nomeResponsavel(item: AtribuicaoApresentacao) {
  return item.classroomName ?? item.freeResponsible ?? "Responsável não informado";
}

export function ResponsaveisApresentacoes({ edicao, dias, dia, definirDia }: {
  edicao: ViewerEdition;
  dias: string[];
  dia: string;
  definirDia: (dia: string) => void;
}) {
  const podeGerir = (permite(edicao, "presentations:create") || permite(edicao, "presentations:edit") || permite(edicao, "presentations:delete")) && !edicao.readOnly;
  const lista = useRecurso(async () => {
    const resposta = await listarAtribuicoes(edicao.id);
    return { edicaoId: edicao.id, assignments: resposta.assignments };
  }, [edicao.id]);
  const turmas = useRecurso(() => (podeGerir ? listarTurmasPainel(edicao.id) : Promise.resolve([])), [edicao.id, podeGerir]);
  const [modal, setModal] = useState<{ kind: PresentationKind; atribuicao: AtribuicaoApresentacao | null } | null>(null);
  const [exclusao, setExclusao] = useState<AtribuicaoApresentacao | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [erroAcao, setErroAcao] = useState("");
  const [aviso, setAviso] = useState("");
  const manterAviso = useRef(false);
  const pacote = lista.dados?.edicaoId === edicao.id ? lista.dados : null;
  const atribuicoes = pacote?.assignments ?? [];
  const carregandoLista = !lista.erro && pacote === null;

  useEffect(() => {
    if (manterAviso.current) {
      manterAviso.current = false;
      return;
    }
    setAviso("");
    setErroAcao("");
  }, [dia, edicao.id]);

  async function salvar(corpo: PresentationAssignmentInput) {
    if (!modal) return;
    if (modal.atribuicao) await atualizarAtribuicao(edicao.id, modal.atribuicao.id, corpo);
    else await criarAtribuicao(edicao.id, corpo);
    setModal(null);
    setAviso(modal.atribuicao ? "Atribuição atualizada." : "Atribuição adicionada.");
    setErroAcao("");
    if (corpo.date !== dia && dias.includes(corpo.date)) {
      manterAviso.current = true;
      definirDia(corpo.date);
    }
    lista.recarregar();
  }

  async function confirmarExclusao() {
    if (!exclusao || excluindo) return;
    setExcluindo(true);
    setErroAcao("");
    try {
      await excluirAtribuicao(edicao.id, exclusao.id);
      setExclusao(null);
      setAviso("Atribuição excluída.");
      lista.recarregar();
    } catch (motivo) {
      setErroAcao(mensagemDeErro(motivo));
    } finally {
      setExcluindo(false);
    }
  }

  const podeLancar = podeGerir && dias.length > 0;

  return (
    <div className="grid min-w-0 gap-8">
      {podeGerir && turmas.erro ? <Alerta>{turmas.erro}</Alerta> : null}
      {erroAcao && !exclusao ? <Alerta>{erroAcao}</Alerta> : null}
      {aviso ? <Aviso>{aviso}</Aviso> : null}
      <EstadoConsulta erro={lista.erro} carregando={carregandoLista} rotulo="Carregando os responsáveis…">
        {pacote ? (
          <div className="grid min-w-0 gap-8">
            {secoes.map((secao) => (
              <SecaoResponsavel
                key={secao.kind}
                kind={secao.kind}
                titulo={secao.titulo}
                descricao={secao.descricao}
                icone={secao.icone}
                vazio={secao.vazio}
                dia={dia}
                itens={atribuicoes}
                podeGerir={podeLancar}
                aoAdicionar={() => {
                  setErroAcao("");
                  setAviso("");
                  setModal({ kind: secao.kind, atribuicao: null });
                }}
                aoEditar={(item) => {
                  setErroAcao("");
                  setAviso("");
                  setModal({ kind: secao.kind, atribuicao: item });
                }}
                aoExcluir={(item) => {
                  setErroAcao("");
                  setAviso("");
                  setExclusao(item);
                }}
              />
            ))}
          </div>
        ) : null}
      </EstadoConsulta>
      {modal ? (
        <ModalAtribuicao
          key={modal.atribuicao?.id ?? `nova-${modal.kind}`}
          kind={modal.kind}
          dias={dias}
          dia={dia}
          turmas={turmas.dados ?? []}
          atribuicao={modal.atribuicao}
          aoFechar={() => setModal(null)}
          aoSalvar={salvar}
        />
      ) : null}
      {exclusao ? (
        <ConfirmacaoExclusao
          atribuicao={exclusao}
          excluindo={excluindo}
          erro={erroAcao}
          aoCancelar={() => {
            if (!excluindo) setExclusao(null);
          }}
          aoConfirmar={confirmarExclusao}
        />
      ) : null}
    </div>
  );
}

function SecaoResponsavel({
  kind,
  titulo,
  descricao,
  icone: Icone,
  vazio,
  dia,
  itens,
  podeGerir,
  aoAdicionar,
  aoEditar,
  aoExcluir,
}: {
  kind: PresentationKind;
  titulo: string;
  descricao: string;
  icone: LucideIcon;
  vazio: string;
  dia: string;
  itens: AtribuicaoApresentacao[];
  podeGerir: boolean;
  aoAdicionar: () => void;
  aoEditar: (item: AtribuicaoApresentacao) => void;
  aoExcluir: (item: AtribuicaoApresentacao) => void;
}) {
  const tituloId = useId();
  const oracao = kind === "PRAYER";
  const doDia = oracao ? [] : atribuicoesDoDia(itens, dia, kind);
  const momentos = oracao ? momentosOracaoDoDia(itens, dia) : [];
  return (
    <section aria-labelledby={tituloId} className="grid min-w-0 content-start gap-3 rounded-[24px] border border-[#d5e6f6] bg-white p-4 shadow-[0_1px_2px_#18324b0a] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#eaf3fc] text-brand">
            <Icone size={20} aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 id={tituloId} className="text-lg font-bold tracking-[-0.03em] text-[#243b56]">{titulo}</h2>
            <p className="mt-0.5 text-sm leading-relaxed text-[#5d738c]">{descricao}</p>
          </div>
        </div>
        {podeGerir ? (
          <Button type="button" className="w-auto shrink-0" onClick={aoAdicionar}>
            <Plus aria-hidden />
            Adicionar
          </Button>
        ) : null}
      </div>
      {dia && oracao ? (
        <ol className="grid min-w-0 gap-2">
          {momentos.map((momento) => (
            <li key={momento.momento} className="min-w-0">
              <article className={cn("min-w-0 rounded-2xl border px-3.5 py-3", momento.responsaveis.length ? "border-[#e2e9f1] bg-[#f8fbfe]" : "border-dashed border-[#ead7a4] bg-[#fffaf2]")}>
                <h3 className="text-sm font-bold text-brand">{momento.rotulo}</h3>
                {momento.responsaveis.length === 0 ? (
                  <p className="mt-1 text-sm font-semibold text-[#8a6230]">Pendente</p>
                ) : (
                  <ul className="mt-2 grid gap-2">
                    {momento.responsaveis.map((item) => {
                      const responsavel = detalheResponsavel(item);
                      return (
                        <li key={item.id} className="flex min-w-0 items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-bold tracking-wide text-[#5d738c]">{responsavel.origem}</p>
                            <p className="text-base font-bold break-words text-[#243b56]">{responsavel.nome}</p>
                          </div>
                          {podeGerir ? <AcoesItem titulo={titulo} responsavel={responsavel.nome} aoEditar={() => aoEditar(item)} aoExcluir={() => aoExcluir(item)} /> : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </article>
            </li>
          ))}
        </ol>
      ) : null}
      {dia && !oracao && doDia.length === 0 ? <Vazio>{vazio}</Vazio> : null}
      {dia && !oracao && doDia.length > 0 ? (
        <ol className="grid min-w-0 gap-2">
          {doDia.map((item) => {
            const responsavel = detalheResponsavel(item);
            return (
              <li key={item.id} className="min-w-0">
                <article className="flex min-w-0 items-start gap-2 rounded-2xl border border-[#e2e9f1] bg-[#f8fbfe] px-3.5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold tracking-wide text-[#5d738c]">{responsavel.origem}</p>
                    <p className="mt-1 text-base font-bold break-words text-[#243b56]">{responsavel.nome}</p>
                  </div>
                  {podeGerir ? <AcoesItem titulo={titulo} responsavel={responsavel.nome} aoEditar={() => aoEditar(item)} aoExcluir={() => aoExcluir(item)} /> : null}
                </article>
              </li>
            );
          })}
        </ol>
      ) : null}
    </section>
  );
}

function detalheResponsavel(item: AtribuicaoApresentacao) {
  if (item.classroomName) return { origem: "Turma", nome: item.classroomName };
  if (item.freeResponsible) return { origem: "Responsável", nome: item.freeResponsible };
  return { origem: "Responsável", nome: nomeResponsavel(item) };
}

function AcoesItem({ titulo, responsavel, aoEditar, aoExcluir }: {
  titulo: string;
  responsavel: string;
  aoEditar: () => void;
  aoExcluir: () => void;
}) {
  return (
    <div className="flex shrink-0 gap-0.5">
      <Acao rotulo="Editar" descricao={`Editar ${titulo.toLowerCase()} de ${responsavel}`} className="text-[#5d738c] hover:bg-[#eaf3fc] hover:text-brand" onClick={aoEditar}>
        <Pencil aria-hidden className="size-3.5" />
      </Acao>
      <Acao rotulo="Excluir" descricao={`Excluir ${titulo.toLowerCase()} de ${responsavel}`} className="text-[#8a6270] hover:bg-[#f8eef0] hover:text-feedback-error" onClick={aoExcluir}>
        <Trash2 aria-hidden className="size-3.5" />
      </Acao>
    </div>
  );
}

function Acao({ rotulo, descricao, className, children, onClick }: {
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
      className={cn("group/acao relative grid size-8 place-items-center rounded-lg focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none", className)}
    >
      {children}
      <span id={dicaId} role="tooltip" className="pointer-events-none absolute right-0 bottom-[calc(100%+6px)] z-20 rounded-md bg-[#243b56] px-2 py-1 text-[11px] font-semibold whitespace-nowrap text-white opacity-0 shadow-sm group-hover/acao:opacity-100 group-focus-visible/acao:opacity-100">
        {rotulo}
      </span>
    </button>
  );
}

function ConfirmacaoExclusao({ atribuicao, excluindo, erro, aoCancelar, aoConfirmar }: {
  atribuicao: AtribuicaoApresentacao;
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
  const rotulo = rotuloDiaColonia(atribuicao.date);
  const detalhe = [
    presentationKindLabels[atribuicao.kind],
    atribuicao.prayerMoment ? prayerMomentLabels[atribuicao.prayerMoment] : "",
    nomeResponsavel(atribuicao),
    rotulo?.completo ?? atribuicao.date,
  ].filter(Boolean).join(" · ");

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
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#162b4666] p-3 sm:items-center" onMouseDown={() => { if (!excluindo) aoCancelar(); }}>
      <div
        ref={dialogo}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="excluir-atribuicao"
        aria-describedby="excluir-atribuicao-descricao"
        className="grid w-full max-w-md gap-4 rounded-[24px] border border-[#ead7a4] bg-white p-5 shadow-[0_24px_60px_#18324b33] sm:p-6"
        onMouseDown={(evento) => evento.stopPropagation()}
      >
        <div>
          <h2 id="excluir-atribuicao" className="text-lg font-bold tracking-[-0.02em] text-[#243b56]">Excluir esta atribuição?</h2>
          <p id="excluir-atribuicao-descricao" className="mt-2 text-sm leading-relaxed text-[#526780]">
            <strong className="font-semibold text-[#243b56]">{detalhe}</strong>
            {" sai da lista desta edição."}
          </p>
        </div>
        {erro ? <Alerta>{erro}</Alerta> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={aoCancelar} disabled={excluindo}>Cancelar</Button>
          <Button type="button" variant="danger" className="w-full sm:w-auto" loading={excluindo} onClick={aoConfirmar}>Excluir</Button>
        </div>
      </div>
    </div>
  );
}
