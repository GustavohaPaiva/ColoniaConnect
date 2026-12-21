import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { ArrowLeft, CalendarDays, Check, LockKeyhole } from "lucide-react";
import type { ViewerEdition } from "@colonia/shared";
import { permite } from "@/lib/permissoes";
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
import {
  ativarEdicao,
  obterEdicao,
  salvarDiasFuncionamento,
} from "../edicoes.api";
import type { EdicaoResumo } from "../edicoes.types";
import { identificadorValido } from "../edicoes.endereco";
import { rotulosSituacaoEdicao, tonsSituacaoEdicao } from "../edicoes.rotulos";
import { CalendarioDiasColonia } from "./CalendarioDiasColonia";
import { ModalEncerrarEdicao } from "./ModalEncerrarEdicao";
import { OrganizacaoEdicao } from "./OrganizacaoEdicao";

function BotaoVoltar({
  aoVoltar,
  botaoRef,
}: {
  aoVoltar: () => void;
  botaoRef?: Ref<HTMLButtonElement>;
}) {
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

function Secao({
  icone,
  titulo,
  descricao,
  children,
}: {
  icone: ReactNode;
  titulo: string;
  descricao?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5">
      <div className="mb-4 flex items-start gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand">
          {icone}
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-bold tracking-[-0.2px] text-[#243b56]">
            {titulo}
          </h2>
          {descricao ? (
            <p className="mt-1 text-sm text-[#6d8298]">{descricao}</p>
          ) : null}
        </div>
      </div>
      {children}
    </section>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-2xl bg-[#f8fbfe] px-3 py-3">
      <dt className="text-[11px] font-semibold tracking-[0.04em] text-[#6d8298]">
        {rotulo}
      </dt>
      <dd className="mt-1 text-sm font-bold text-[#243b56]">{valor}</dd>
    </div>
  );
}

export function DetalheEdicao({
  edicao,
  edicoes = [],
  edicaoFichaId,
  podeUsar,
  aoVoltar,
  aoUsar,
  aoAtualizarSessao,
  aoAtualizarLista,
  aoExcluir,
  aoAvisar,
}: {
  edicao: ViewerEdition | null;
  edicoes?: ViewerEdition[];
  edicaoFichaId: string;
  podeUsar: boolean;
  aoVoltar: () => void;
  aoUsar: (id: string) => void;
  aoAtualizarSessao: () => Promise<void>;
  aoAtualizarLista: () => void;
  aoExcluir: (edicao: Pick<EdicaoResumo, "id" | "name" | "year">) => void;
  aoAvisar?: (texto: string) => void;
}) {
  const voltar = useRef<HTMLButtonElement>(null);
  const consulta = useRecurso(() => {
    if (!identificadorValido(edicaoFichaId))
      return Promise.reject(new ErroApi(404, "Edição não encontrada."));
    return obterEdicao(edicaoFichaId);
  }, [edicaoFichaId]);
  const detalhe = consulta.dados;
  const [dias, setDias] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [ativando, setAtivando] = useState(false);
  const [erroAcao, setErroAcao] = useState("");
  const [aviso, setAviso] = useState("");
  const [aba, setAba] = useState<"dias" | "organizacao">("dias");
  const [encerrando, setEncerrando] = useState(false);
  const referencia =
    edicoes.find((item) => item.id === (detalhe?.id ?? edicaoFichaId)) ??
    (edicao?.id === edicaoFichaId ? edicao : null);
  const emUso = edicao?.id === edicaoFichaId;
  const podeGerir = Boolean(
    referencia &&
    permite(referencia, "editions:edit") &&
    detalhe?.status !== "CLOSED",
  );
  const podeAdministrar = Boolean(
    referencia && permite(referencia, "access:manage"),
  );
  const podeExcluir = Boolean(
    referencia && permite(referencia, "editions:delete"),
  );
  const podeEncerrar = Boolean(
    referencia &&
    permite(referencia, "edition:close") &&
    detalhe?.status === "ACTIVE",
  );
  const negado =
    consulta.erro.includes("Acesso indisponível") ||
    consulta.erro.includes("não tem acesso");
  const ausente =
    consulta.erro.includes("Edição não encontrada") ||
    consulta.erro.includes("não encontrada");
  const falha = Boolean(consulta.erro) && !negado && !ausente;
  const alterado = detalhe
    ? JSON.stringify([...dias].sort()) !==
      JSON.stringify([...detalhe.operatingDays].sort())
    : false;

  useEffect(() => {
    voltar.current?.focus();
  }, [edicaoFichaId]);

  useEffect(() => {
    if (detalhe) setDias(detalhe.operatingDays);
  }, [detalhe]);

  useEffect(() => {
    setAba("dias");
  }, [edicaoFichaId]);

  async function salvarDias() {
    if (!detalhe || salvando) return;
    setSalvando(true);
    setErroAcao("");
    try {
      const resposta = await salvarDiasFuncionamento(detalhe.id, dias);
      setDias(resposta.dates);
      setAviso("Dias de funcionamento atualizados.");
      await aoAtualizarSessao();
      aoAtualizarLista();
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
      setAviso(
        "Edição ativada. Ela passa a aparecer para os demais perfis vinculados.",
      );
      await aoAtualizarSessao();
      aoAtualizarLista();
      consulta.recarregar();
    } catch (motivo) {
      setErroAcao(mensagemDeErro(motivo));
    } finally {
      setAtivando(false);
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
        {falha ? (
          <Alerta>{consulta.erro}</Alerta>
        ) : (
          <Vazio>Edição não encontrada.</Vazio>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <BotaoVoltar aoVoltar={aoVoltar} botaoRef={voltar} />
      <section className="relative overflow-hidden rounded-[28px] border border-[#d5e6f6] bg-[radial-gradient(ellipse_at_100%_0%,#d7ebfc_0%,transparent_42%),linear-gradient(135deg,#f4f9ff_0%,#ffffff_62%)] p-6 shadow-[0_10px_30px_#1c549012] sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-bold tracking-[0.18em] text-brand">
              DETALHES DA EDIÇÃO
            </p>
            <h2 className="mt-2 text-[1.85rem] leading-none font-bold tracking-[-0.04em] text-[#243b56] sm:text-4xl">
              {detalhe.name}
            </h2>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold",
                  tonsSituacaoEdicao[detalhe.status],
                )}
              >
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
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                onClick={() => aoUsar(detalhe.id)}
              >
                Usar esta edição
              </Button>
            ) : null}
            {podeGerir && detalhe.status === "DRAFT" ? (
              <Button
                type="button"
                className="w-full sm:w-auto"
                loading={ativando}
                onClick={ativar}
              >
                Ativar edição
              </Button>
            ) : null}
            {podeExcluir ? (
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                onClick={() =>
                  aoExcluir({
                    id: detalhe.id,
                    name: detalhe.name,
                    year: detalhe.year,
                  })
                }
              >
                Excluir edição
              </Button>
            ) : null}
          </div>
        </div>
        <dl className="mt-6 grid gap-2 sm:grid-cols-3">
          <Dado rotulo="Ano" valor={String(detalhe.year)} />
          <Dado
            rotulo="Situação"
            valor={rotulosSituacaoEdicao[detalhe.status]}
          />
          <Dado
            rotulo="Dias configurados"
            valor={String(detalhe.operatingDays.length)}
          />
        </dl>
      </section>

      {aviso ? <Aviso>{aviso}</Aviso> : null}
      {erroAcao ? <Alerta>{erroAcao}</Alerta> : null}

      <div
        role="tablist"
        aria-label="Seções da edição"
        className="flex flex-wrap gap-2"
      >
        <button
          type="button"
          role="tab"
          id="aba-dias"
          aria-selected={aba === "dias"}
          aria-controls="painel-dias"
          className={cn(
            "rounded-full border px-3 py-1.5 text-sm font-semibold focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none",
            aba === "dias"
              ? "border-brand bg-[#eaf3fc] text-brand-dark"
              : "border-[#e2e9f1] bg-white text-[#526780]",
          )}
          onClick={() => setAba("dias")}
        >
          Dias da Colônia
        </button>
        <button
          type="button"
          role="tab"
          id="aba-organizacao"
          aria-selected={aba === "organizacao"}
          aria-controls="painel-organizacao"
          className={cn(
            "rounded-full border px-3 py-1.5 text-sm font-semibold focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none",
            aba === "organizacao"
              ? "border-brand bg-[#eaf3fc] text-brand-dark"
              : "border-[#e2e9f1] bg-white text-[#526780]",
          )}
          onClick={() => setAba("organizacao")}
        >
          Organização
        </button>
      </div>

      {aba === "dias" ? (
        <div role="tabpanel" id="painel-dias" aria-labelledby="aba-dias">
          <Secao
            icone={<CalendarDays className="size-4" aria-hidden />}
            titulo="Dias da Colônia"
            descricao={
              podeGerir
                ? "Selecione os dias desta edição. Segunda a sexta são preparação. Sábado e domingo têm a operação completa. As datas precisam pertencer ao ano da edição."
                : "Dias desta edição. Segunda a sexta são preparação. Sábado e domingo têm a operação completa."
            }
          >
            <CalendarioDiasColonia
              ano={detalhe.year}
              selecionados={dias}
              somenteLeitura={!podeGerir}
              aoAlternar={(iso) =>
                setDias((atuais) =>
                  atuais.includes(iso)
                    ? atuais.filter((item) => item !== iso)
                    : [...atuais, iso].sort(),
                )
              }
            />
            {podeGerir ? (
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={!alterado || salvando}
                  onClick={() => setDias(detalhe.operatingDays)}
                >
                  Descartar alterações
                </Button>
                <Button
                  type="button"
                  className="w-full"
                  loading={salvando}
                  disabled={!alterado}
                  onClick={salvarDias}
                >
                  Salvar dias
                </Button>
              </div>
            ) : null}
          </Secao>
        </div>
      ) : (
        <div
          role="tabpanel"
          id="painel-organizacao"
          aria-labelledby="aba-organizacao"
        >
          <OrganizacaoEdicao
            edicaoId={detalhe.id}
            podeGerir={Boolean(podeGerir)}
            podeAdministrar={podeAdministrar}
            podeAlterarAcesso={podeAdministrar && detalhe.status !== "CLOSED"}
          />
        </div>
      )}

      {podeEncerrar && detalhe ? (
        <Secao
          icone={<LockKeyhole className="size-4" aria-hidden />}
          titulo="Encerramento da edição"
          descricao="Encerrar revoga o acesso de todas as pessoas nesta edição, inclusive o da coordenação geral, e bloqueia novas operações. Os registros permanecem. As contas e as outras edições não mudam. Esta ação não reabre a edição."
        >
          <Button
            type="button"
            variant="danger"
            className="w-full"
            onClick={() => setEncerrando(true)}
          >
            Encerrar edição
          </Button>
        </Secao>
      ) : null}
      {encerrando && detalhe ? (
        <ModalEncerrarEdicao
          edicaoId={detalhe.id}
          aoFechar={() => setEncerrando(false)}
          aoConcluir={() => {
            setEncerrando(false);
            aoAvisar?.(
              "Edição encerrada. Os acessos desta edição foram revogados e os registros permanecem.",
            );
            void aoAtualizarSessao().then(() => aoAtualizarLista());
          }}
        />
      ) : null}
    </div>
  );
}
