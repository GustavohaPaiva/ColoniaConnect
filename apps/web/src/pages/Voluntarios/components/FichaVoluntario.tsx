import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { ArrowLeft, CalendarDays, ClipboardList, MapPin, Phone, ShieldAlert, UserRound, UserX } from "lucide-react";
import { participationFunctionLabels, roleLabels, type ParticipationFunction, type ViewerEdition, type VolunteerDetail, type VolunteerNote } from "@colonia/shared";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Carregando } from "@/components/ui/Carregando";
import { IndicadorSecao, SecaoRecolhivel } from "@/components/ui/SecaoRecolhivel";
import { Button } from "@/components/ui/button";
import { formatarDataBrasileira } from "@/lib/datas";
import { mensagemDeErro } from "@/lib/erros";
import { permite } from "@/lib/permissoes";
import { cn } from "@/lib/utils";
import { formatarTelefone, linhaParticipacao, situacaoDe } from "../voluntarios.apresentacao";
import { listarNotasVoluntario } from "../voluntarios.api";
import { rotulosSituacao, tonsSituacao } from "../voluntarios.rotulos";
import { HistoricoNotasVoluntario } from "./HistoricoNotasVoluntario";
import { ModalExcluirVoluntario } from "./ModalExcluirVoluntario";
import { ModalNotaVoluntario } from "./ModalNotaVoluntario";

function Secao({ icone, titulo, children, className }: { icone: ReactNode; titulo: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5", className)}>
      <div className="mb-4 flex items-center gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand">{icone}</span>
        <h2 className="text-sm font-bold tracking-[-0.2px] text-[#243b56]">{titulo}</h2>
      </div>
      {children}
    </section>
  );
}

function BotaoVoltar({ aoVoltar, botaoRef }: { aoVoltar: () => void; botaoRef?: Ref<HTMLButtonElement> }) {
  return (
    <button ref={botaoRef} type="button" onClick={aoVoltar} className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-[#526780] hover:bg-[#eaf3fc] hover:text-brand focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none">
      <ArrowLeft className="size-3.5" aria-hidden />
      Voltar
    </button>
  );
}

function dataHora(valor: string) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(valor));
}

export function FichaVoluntario({
  edicao,
  detalhe,
  carregando,
  erro,
  coordenacaoGeral,
  aoVoltar,
  aoExcluir,
}: {
  edicao: ViewerEdition;
  detalhe: VolunteerDetail | null;
  carregando: boolean;
  erro: string;
  coordenacaoGeral: boolean;
  aoVoltar: () => void;
  aoExcluir: (nome: string) => void;
}) {
  const voltar = useRef<HTMLButtonElement>(null);
  const atual = detalhe?.participations.find((item) => item.edition.id === edicao.id) ?? null;
  const situacao = situacaoDe(atual);
  const endereco = detalhe?.address;
  const temEndereco = Boolean(endereco?.street || endereco?.number || endereco?.neighborhood);
  const podeObservar = permite(edicao, "volunteers:read");
  const podeRegistrarObservacao = permite(edicao, "volunteers:write") && !edicao.readOnly;
  const podeVerOcorrencias = coordenacaoGeral && edicao.role === "COORDINATION";
  const [observacoesAbertas, setObservacoesAbertas] = useState(true);
  const [ocorrenciasAbertas, setOcorrenciasAbertas] = useState(true);
  const [observacoes, setObservacoes] = useState<VolunteerNote[]>([]);
  const [ocorrencias, setOcorrencias] = useState<VolunteerNote[]>([]);
  const [erroNotas, setErroNotas] = useState("");
  const [aviso, setAviso] = useState("");
  const [modalObservacao, setModalObservacao] = useState(false);
  const [modalOcorrencia, setModalOcorrencia] = useState(false);
  const [modalExclusao, setModalExclusao] = useState(false);

  useEffect(() => {
    voltar.current?.focus();
  }, [detalhe?.id]);

  useEffect(() => {
    setAviso("");
    setErroNotas("");
    setModalObservacao(false);
    setModalOcorrencia(false);
    setModalExclusao(false);
    setObservacoes([]);
    setOcorrencias([]);
    if (!detalhe?.id) return;
    let ativo = true;
    if (podeObservar) {
      listarNotasVoluntario(edicao.id, detalhe.id, "OBSERVATION")
        .then((pagina) => { if (ativo) setObservacoes(pagina.items); })
        .catch((motivo) => { if (ativo) setErroNotas(mensagemDeErro(motivo)); });
    }
    if (podeVerOcorrencias) {
      listarNotasVoluntario(edicao.id, detalhe.id, "OCCURRENCE")
        .then((pagina) => { if (ativo) setOcorrencias(pagina.items); })
        .catch((motivo) => { if (ativo) setErroNotas(mensagemDeErro(motivo)); });
    }
    return () => { ativo = false; };
  }, [detalhe?.id, edicao.id, podeObservar, podeVerOcorrencias]);

  async function recarregarNotas() {
    if (!detalhe) return;
    if (podeObservar) {
      const pagina = await listarNotasVoluntario(edicao.id, detalhe.id, "OBSERVATION");
      setObservacoes(pagina.items);
    }
    if (podeVerOcorrencias) {
      const pagina = await listarNotasVoluntario(edicao.id, detalhe.id, "OCCURRENCE");
      setOcorrencias(pagina.items);
    }
  }

  return (
    <div className="grid gap-4">
      {!detalhe ? <BotaoVoltar aoVoltar={aoVoltar} botaoRef={voltar} /> : null}
      {carregando && !detalhe ? <Carregando rotulo="Carregando a ficha…" /> : null}
      {erro ? <Alerta>{erro}</Alerta> : null}
      {detalhe ? (
        <>
          <header className="rounded-[22px] border border-[#d7e6f4] bg-[linear-gradient(135deg,#f4f9ff_0%,#ffffff_70%)] p-4 shadow-[0_1px_2px_#18324b08] sm:p-5">
            <div className="mb-4"><BotaoVoltar aoVoltar={aoVoltar} botaoRef={voltar} /></div>
            <div className="flex items-start gap-3 sm:gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#eaf3fc] text-brand" aria-hidden><UserRound className="size-6" /></span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-[0.08em] text-brand">FICHA DO VOLUNTÁRIO</p>
                <h1 className="mt-1 text-2xl leading-tight font-bold tracking-[-0.4px] text-[#243b56] sm:text-3xl">{detalhe.fullName}</h1>
                <p className="mt-2 text-sm text-[#526780]">{linhaParticipacao(atual)}</p>
                <span className={cn("mt-3 inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold", tonsSituacao[situacao])}>{rotulosSituacao[situacao]}</span>
              </div>
            </div>
          </header>
          {aviso ? <Aviso>{aviso}</Aviso> : null}
          {erroNotas ? <Alerta>{erroNotas}</Alerta> : null}
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Secao icone={<UserRound className="size-4" aria-hidden />} titulo="Dados pessoais">
              <dl className="grid gap-3 text-sm">
                <div>
                  <dt className="text-xs font-semibold tracking-[0.04em] text-[#7b8ea5]">NASCIMENTO</dt>
                  <dd className="mt-1 text-[#344b65]">{detalhe.birthDate ? formatarDataBrasileira(detalhe.birthDate) : "Não informado."}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold tracking-[0.04em] text-[#7b8ea5]">TELEFONE</dt>
                  <dd className="mt-1 text-[#344b65]">{detalhe.phone ? formatarTelefone(detalhe.phone) : "Não informado."}</dd>
                </div>
                {detalhe.createdAt ? (
                  <div>
                    <dt className="text-xs font-semibold tracking-[0.04em] text-[#7b8ea5]">CADASTRO</dt>
                    <dd className="mt-1 text-[#344b65]">{dataHora(detalhe.createdAt)}</dd>
                  </div>
                ) : null}
              </dl>
            </Secao>
            <Secao icone={<MapPin className="size-4" aria-hidden />} titulo="Endereço">
              <p className="text-sm text-[#344b65]">{temEndereco ? `${[endereco?.street, endereco?.number].filter(Boolean).join(", ")}${endereco?.neighborhood ? ` — ${endereco.neighborhood}` : ""}` : "Endereço não informado."}</p>
            </Secao>
            <Secao className="lg:col-span-2" icone={<Phone className="size-4" aria-hidden />} titulo="Contato de emergência">
              {detalhe.emergency ? (
                <div className="rounded-2xl border border-[#e8eef5] bg-[#f8fbfe] px-3 py-3 text-sm">
                  <p className="font-semibold text-[#243b56]">{detalhe.emergency.fullName}</p>
                  <p className="mt-0.5 text-[#526780]">{detalhe.emergency.relationship}</p>
                  <p className="mt-2 text-[#344b65]">Telefone {formatarTelefone(detalhe.emergency.phone)}</p>
                </div>
              ) : <p className="text-sm text-muted-foreground">Nenhum contato de emergência informado.</p>}
            </Secao>
          </div>
          <Secao icone={<CalendarDays className="size-4" aria-hidden />} titulo="Participações">
            {detalhe.participations.length ? (
              <ul className="grid gap-2">
                {detalhe.participations.map((item) => {
                  const chave = situacaoDe(item);
                  return (
                    <li key={`${item.edition.id}-${item.role}-${item.classroomName ?? ""}-${item.teamName ?? ""}-${item.active}`} className="rounded-2xl border border-[#e8eef5] bg-[#f8fbfe] px-3 py-3 text-sm">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="font-semibold text-[#243b56]">{item.edition.name} {item.edition.year}</p>
                        <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold", tonsSituacao[chave])}>{rotulosSituacao[chave]}</span>
                      </div>
                      <p className="mt-1 text-[#526780]">{roleLabels[item.role] ?? participationFunctionLabels[item.role as ParticipationFunction] ?? item.role}{[item.teamName, item.classroomName].filter(Boolean).length ? ` · ${[item.teamName, item.classroomName].filter(Boolean).join(" · ")}` : ""}</p>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-muted-foreground">Nenhuma participação registrada.</p>}
          </Secao>
          {podeObservar ? (
            <SecaoRecolhivel
              idTitulo="voluntario-observacoes"
              titulo="Observações"
              icone={<ClipboardList className="size-4" aria-hidden />}
              indicadores={<IndicadorSecao>{observacoes.length === 1 ? "1 registro" : `${observacoes.length} registros`}</IndicadorSecao>}
              acao={podeRegistrarObservacao ? (
                <Button type="button" variant="outline" className="h-8 min-h-8 w-full rounded-full px-3 text-xs sm:w-auto" onClick={() => setModalObservacao(true)}>
                  Registrar observação
                </Button>
              ) : null}
              aberta={observacoesAbertas}
              aoAlternar={() => setObservacoesAbertas((atual) => !atual)}
            >
              <HistoricoNotasVoluntario notas={observacoes} vazio="Nenhuma observação registrada nesta ficha." />
            </SecaoRecolhivel>
          ) : null}
          {podeVerOcorrencias ? (
            <SecaoRecolhivel
              idTitulo="voluntario-ocorrencias"
              titulo="Ocorrências"
              icone={<ShieldAlert className="size-4" aria-hidden />}
              indicadores={<IndicadorSecao>{ocorrencias.length === 1 ? "1 registro" : `${ocorrencias.length} registros`}</IndicadorSecao>}
              acao={!edicao.readOnly ? (
                <Button type="button" className="h-8 min-h-8 w-full rounded-full px-3 text-xs sm:w-auto" onClick={() => setModalOcorrencia(true)}>
                  Registrar ocorrência
                </Button>
              ) : null}
              aberta={ocorrenciasAbertas}
              aoAlternar={() => setOcorrenciasAbertas((atual) => !atual)}
            >
              <HistoricoNotasVoluntario notas={ocorrencias} vazio="Nenhuma ocorrência registrada nesta ficha." />
            </SecaoRecolhivel>
          ) : null}
          {coordenacaoGeral ? (
            <section className="rounded-[22px] border border-[#f0d0d3] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5">
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#fdf6f6] text-feedback-error" aria-hidden>
                  <UserX className="size-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold tracking-[-0.2px] text-[#243b56]">Excluir voluntário</h2>
                  <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#526780]">
                    A exclusão definitiva só é permitida quando o cadastro não tem conta, vínculos nem histórico. Os registros existentes permanecem preservados.
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <Button type="button" variant="danger" className="h-10 min-h-10 w-full rounded-full px-4" onClick={() => setModalExclusao(true)}>
                  <UserX aria-hidden />
                  Excluir voluntário
                </Button>
              </div>
            </section>
          ) : null}
          {modalObservacao ? (
            <ModalNotaVoluntario
              edicaoId={edicao.id}
              voluntarioId={detalhe.id}
              voluntario={detalhe.fullName}
              tipo="OBSERVATION"
              aoFechar={() => setModalObservacao(false)}
              aoConcluir={() => {
                setModalObservacao(false);
                setAviso("Observação registrada.");
                void recarregarNotas();
              }}
            />
          ) : null}
          {modalOcorrencia ? (
            <ModalNotaVoluntario
              edicaoId={edicao.id}
              voluntarioId={detalhe.id}
              voluntario={detalhe.fullName}
              tipo="OCCURRENCE"
              aoFechar={() => setModalOcorrencia(false)}
              aoConcluir={() => {
                setModalOcorrencia(false);
                setAviso("Ocorrência registrada.");
                void recarregarNotas();
              }}
            />
          ) : null}
          {modalExclusao ? (
            <ModalExcluirVoluntario
              voluntarioId={detalhe.id}
              nome={detalhe.fullName}
              aoFechar={() => setModalExclusao(false)}
              aoConcluir={() => {
                setModalExclusao(false);
                aoExcluir(detalhe.fullName);
              }}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
