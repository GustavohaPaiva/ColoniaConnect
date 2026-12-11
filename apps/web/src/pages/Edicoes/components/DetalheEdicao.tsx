import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { ArrowLeft, CalendarDays, Check, ListChecks, Trash2 } from "lucide-react";
import type { ViewerEdition } from "@colonia/shared";
import { AcessoNegado } from "@/components/ui/AcessoNegado";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Carregando } from "@/components/ui/Carregando";
import { Vazio } from "@/components/ui/Vazio";
import { Button } from "@/components/ui/button";
import { useRecurso } from "@/hooks/useRecurso";
import { mensagemDeErro } from "@/lib/erros";
import { cn } from "@/lib/utils";
import { ErroApi } from "@/services/api";
import { ativarEdicao, criarEstruturaEdicao, excluirEdicao, obterEdicao, salvarDiasFuncionamento } from "../edicoes.api";
import { identificadorValido } from "../edicoes.endereco";
import { rotulosSituacaoEdicao, tonsSituacaoEdicao } from "../edicoes.rotulos";
import { CalendarioDiasColonia } from "./CalendarioDiasColonia";

function BotaoVoltar({ aoVoltar, botaoRef }: { aoVoltar: () => void; botaoRef?: Ref<HTMLButtonElement> }) {
  return (
    <button
      ref={botaoRef}
      type="button"
      onClick={aoVoltar}
      className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-[#526780] hover:bg-[#eaf3fc] hover:text-brand focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
    >
      <ArrowLeft className="size-3.5" aria-hidden />
      Voltar às edições
    </button>
  );
}

function Secao({ icone, titulo, descricao, children }: { icone: ReactNode; titulo: string; descricao?: string; children: ReactNode }) {
  return (
    <section className="rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5">
      <div className="mb-4 flex items-start gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand">{icone}</span>
        <div className="min-w-0">
          <h2 className="text-sm font-bold tracking-[-0.2px] text-[#243b56]">{titulo}</h2>
          {descricao ? <p className="mt-1 text-sm text-[#6d8298]">{descricao}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-2xl bg-[#f8fbfe] px-3 py-3">
      <dt className="text-[11px] font-semibold tracking-[0.04em] text-[#6d8298]">{rotulo}</dt>
      <dd className="mt-1 text-sm font-bold text-[#243b56]">{valor}</dd>
    </div>
  );
}

export function DetalheEdicao({ edicao, edicaoFichaId, podeUsar, aoVoltar, aoUsar, aoAtualizarSessao, aoExcluir }: {
  edicao: ViewerEdition;
  edicaoFichaId: string;
  podeUsar: boolean;
  aoVoltar: () => void;
  aoUsar: (id: string) => void;
  aoAtualizarSessao: () => Promise<void>;
  aoExcluir: () => void;
}) {
  const voltar = useRef<HTMLButtonElement>(null);
  const consulta = useRecurso(() => {
    if (!identificadorValido(edicaoFichaId)) return Promise.reject(new ErroApi(404, "Edição não encontrada."));
    return obterEdicao(edicaoFichaId);
  }, [edicaoFichaId]);
  const detalhe = consulta.dados;
  const [dias, setDias] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [ativando, setAtivando] = useState(false);
  const [estrutura, setEstrutura] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const [erroAcao, setErroAcao] = useState("");
  const [aviso, setAviso] = useState("");
  const emUso = edicao.id === edicaoFichaId;
  const somenteLeitura = detalhe?.status === "CLOSED" || edicao.readOnly;
  const podeGerir = edicao.role === "COORDINATION" && !somenteLeitura;
  const negado = consulta.erro.includes("Acesso indisponível") || consulta.erro.includes("não tem acesso");
  const ausente = consulta.erro.includes("Edição não encontrada") || consulta.erro.includes("não encontrada");
  const falha = Boolean(consulta.erro) && !negado && !ausente;
  const alterado = detalhe ? JSON.stringify([...dias].sort()) !== JSON.stringify([...detalhe.operatingDays].sort()) : false;

  useEffect(() => {
    voltar.current?.focus();
  }, [edicaoFichaId]);

  useEffect(() => {
    if (detalhe) setDias(detalhe.operatingDays);
  }, [detalhe]);

  async function salvarDias() {
    if (!detalhe || salvando) return;
    setSalvando(true);
    setErroAcao("");
    try {
      const resposta = await salvarDiasFuncionamento(detalhe.id, dias);
      setDias(resposta.dates);
      setAviso("Dias de funcionamento atualizados.");
      await aoAtualizarSessao();
      consulta.recarregar();
    } catch (motivo) {
      setErroAcao(mensagemDeErro(motivo));
    } finally {
      setSalvando(false);
    }
  }

  async function ativar() {
    if (!detalhe || ativando) return;
    setAtivando(true);
    setErroAcao("");
    try {
      await ativarEdicao(detalhe.id);
      setAviso("Edição ativada. Ela passa a aparecer para os demais perfis vinculados.");
      await aoAtualizarSessao();
      consulta.recarregar();
    } catch (motivo) {
      setErroAcao(mensagemDeErro(motivo));
    } finally {
      setAtivando(false);
    }
  }

  async function criarEstrutura() {
    if (!detalhe || estrutura) return;
    setEstrutura(true);
    setErroAcao("");
    try {
      await criarEstruturaEdicao(detalhe.id);
      setAviso("Turmas e equipes padrão criadas para esta edição.");
      consulta.recarregar();
    } catch (motivo) {
      setErroAcao(mensagemDeErro(motivo));
    } finally {
      setEstrutura(false);
    }
  }

  async function confirmarExcluir() {
    if (!detalhe || excluindo) return;
    setExcluindo(true);
    setErroAcao("");
    try {
      await excluirEdicao(detalhe.id);
      await aoAtualizarSessao();
      aoExcluir();
    } catch (motivo) {
      setErroAcao(mensagemDeErro(motivo));
      setConfirmarExclusao(false);
    } finally {
      setExcluindo(false);
    }
  }

  if (consulta.carregando && !detalhe) {
    return (
      <div className="grid gap-4">
        <BotaoVoltar aoVoltar={aoVoltar} botaoRef={voltar} />
        <Carregando rotulo="Carregando edição…" />
      </div>
    );
  }

  if (negado) {
    return (
      <div className="grid gap-4">
        <BotaoVoltar aoVoltar={aoVoltar} botaoRef={voltar} />
        <AcessoNegado />
      </div>
    );
  }

  if (ausente || !detalhe) {
    return (
      <div className="grid gap-4">
        <BotaoVoltar aoVoltar={aoVoltar} botaoRef={voltar} />
        {falha ? <Alerta>{consulta.erro}</Alerta> : <Vazio>Edição não encontrada.</Vazio>}
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <BotaoVoltar aoVoltar={aoVoltar} botaoRef={voltar} />
      <section className="relative overflow-hidden rounded-[28px] border border-[#d5e6f6] bg-[radial-gradient(ellipse_at_100%_0%,#d7ebfc_0%,transparent_42%),linear-gradient(135deg,#f4f9ff_0%,#ffffff_62%)] p-6 shadow-[0_10px_30px_#1c549012] sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-bold tracking-[0.18em] text-brand">DETALHES DA EDIÇÃO</p>
            <h2 className="mt-2 text-[1.85rem] leading-none font-bold tracking-[-0.04em] text-[#243b56] sm:text-4xl">{detalhe.name}</h2>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className={cn("inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold", tonsSituacaoEdicao[detalhe.status])}>
                {rotulosSituacaoEdicao[detalhe.status]}
              </span>
              {emUso ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-brand/20 bg-secondary px-2.5 py-1 text-[11px] font-bold text-brand-dark">
                  <Check className="size-3" aria-hidden />
                  Em uso nesta sessão
                </span>
              ) : null}
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            {!emUso && podeUsar ? (
              <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => aoUsar(detalhe.id)}>
                Usar esta edição
              </Button>
            ) : null}
            {podeGerir && detalhe.status === "DRAFT" ? (
              <Button type="button" className="w-full sm:w-auto" loading={ativando} onClick={ativar}>
                Ativar edição
              </Button>
            ) : null}
          </div>
        </div>
        <dl className="mt-6 grid gap-2 sm:grid-cols-3">
          <Dado rotulo="Ano" valor={String(detalhe.year)} />
          <Dado rotulo="Situação" valor={rotulosSituacaoEdicao[detalhe.status]} />
          <Dado rotulo="Dias configurados" valor={String(detalhe.operatingDays.length)} />
        </dl>
      </section>

      {aviso ? <Aviso>{aviso}</Aviso> : null}
      {erroAcao ? <Alerta>{erroAcao}</Alerta> : null}

      <Secao
        icone={<CalendarDays className="size-4" aria-hidden />}
        titulo="Dias da Colônia"
        descricao="Selecione os sábados e domingos em que a Colônia funcionará nesta edição. O calendário fica restrito ao ano da edição."
      >
        <CalendarioDiasColonia
          ano={detalhe.year}
          selecionados={dias}
          somenteLeitura={!podeGerir}
          aoAlternar={(iso) => setDias((atuais) => atuais.includes(iso) ? atuais.filter((item) => item !== iso) : [...atuais, iso].sort())}
        />
        {podeGerir ? (
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="w-full sm:w-auto" disabled={!alterado || salvando} onClick={() => setDias(detalhe.operatingDays)}>
              Descartar alterações
            </Button>
            <Button type="button" className="w-full sm:w-auto" loading={salvando} disabled={!alterado} onClick={salvarDias}>
              Salvar dias
            </Button>
          </div>
        ) : null}
      </Secao>

      <Secao
        icone={<ListChecks className="size-4" aria-hidden />}
        titulo="Outras configurações"
        descricao="Espaço reservado para futuras configurações desta edição, sem reconstruir a página."
      >
        {podeGerir ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-[#6d8298]">Crie as turmas e equipes padrão desta edição, sem copiar dados de outras edições.</p>
            <Button type="button" variant="outline" className="w-full shrink-0 sm:w-auto" loading={estrutura} onClick={criarEstrutura}>
              Criar turmas e equipes
            </Button>
          </div>
        ) : (
          <p className="text-sm text-[#6d8298]">Nenhuma configuração adicional disponível para o seu perfil.</p>
        )}
      </Secao>

      {podeGerir ? (
        <Secao icone={<Trash2 className="size-4" aria-hidden />} titulo="Exclusão" descricao="A exclusão só é permitida para edições em preparação sem histórico vinculado.">
          {detalhe.canDelete ? (
            confirmarExclusao ? (
              <div role="alertdialog" aria-labelledby="excluir-edicao" className="grid gap-3 rounded-[22px] border border-[#f0d0d3] bg-[#fdf6f6] p-4">
                <h3 id="excluir-edicao" className="text-sm font-bold text-[#243b56]">Excluir esta edição?</h3>
                <p className="text-sm text-[#526780]">Esta ação remove a edição em preparação. Não há exclusão em cascata de histórico.</p>
                <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                  <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setConfirmarExclusao(false)} disabled={excluindo}>Cancelar</Button>
                  <Button type="button" variant="danger" className="w-full sm:w-auto" loading={excluindo} onClick={confirmarExcluir}>Excluir edição</Button>
                </div>
              </div>
            ) : (
              <Button type="button" variant="danger" className="w-full sm:w-auto" onClick={() => setConfirmarExclusao(true)}>
                Excluir edição
              </Button>
            )
          ) : (
            <Aviso>{detalhe.deleteBlockedReason ?? "A exclusão está bloqueada para preservar o histórico."}</Aviso>
          )}
        </Secao>
      ) : null}
    </div>
  );
}
