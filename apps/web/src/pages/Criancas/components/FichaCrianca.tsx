import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import {
  ArrowLeft,
  CalendarDays,
  HeartPulse,
  MapPin,
  Pencil,
  Phone,
  ShieldAlert,
  UserRound,
} from "lucide-react";
import type { ViewerEdition } from "@colonia/shared";
import { Alerta } from "@/components/ui/Alerta";
import { Carregando } from "@/components/ui/Carregando";
import { Button } from "@/components/ui/button";
import { formatarDataBrasileira } from "@/lib/datas";
import { nomesNivel, nomesSituacao, nomesTipo } from "@/lib/rotulos";
import { cn } from "@/lib/utils";
import { rotulosSituacao, tonsSituacao } from "../criancas.rotulos";
import type { CriancaDetalhe, SituacaoCartao } from "../criancas.types";
import { FormularioFicha } from "./FormularioFicha";

function telefone(valor: string) {
  const digitos = valor.replace(/\D/g, "");
  if (digitos.length === 11)
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
  if (digitos.length === 10)
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  return valor;
}

function situacao(valor: string): SituacaoCartao | null {
  if (
    valor === "NONE" ||
    valor === "WAITLISTED" ||
    valor === "RESERVED" ||
    valor === "CONFIRMED" ||
    valor === "CANCELLED"
  )
    return valor;
  return null;
}

function Secao({
  icone,
  titulo,
  children,
  className,
}: {
  icone: ReactNode;
  titulo: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5",
        className,
      )}
    >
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
      Voltar
    </button>
  );
}

export function FichaCrianca({
  edicao,
  detalhe,
  carregando,
  erro,
  podeEditar,
  aoVoltar,
  aoAtualizar,
}: {
  edicao: ViewerEdition;
  detalhe: CriancaDetalhe | null;
  carregando: boolean;
  erro: string;
  podeEditar: boolean;
  aoVoltar: () => void;
  aoAtualizar: () => void;
}) {
  const voltar = useRef<HTMLButtonElement>(null);
  const [editando, setEditando] = useState(false);
  const matricula = detalhe?.history.find(
    (item) => item.edition.id === edicao.id,
  );
  const chaveSituacao = matricula ? situacao(matricula.status) : null;
  const ocorrencias =
    detalhe?.history.flatMap((item) =>
      item.occurrences.map((ocorrencia) => ({
        ...ocorrencia,
        edicao: `${item.edition.name} ${item.edition.year}`,
      })),
    ) ?? [];
  const endereco = detalhe?.address;
  const temEndereco = Boolean(
    endereco && (endereco.street || endereco.neighborhood || endereco.number),
  );
  const semCuidados = Boolean(
    detalhe &&
    !detalhe.restrictions.length &&
    !detalhe.medications.length &&
    detalhe.neuroatypical == null,
  );

  useEffect(() => {
    voltar.current?.focus();
  }, []);

  useEffect(() => {
    setEditando(false);
  }, [detalhe?.id]);

  return (
    <div className="grid gap-4">
      {!detalhe ? <BotaoVoltar aoVoltar={aoVoltar} botaoRef={voltar} /> : null}
      {carregando && !detalhe ? (
        <Carregando rotulo="Carregando a ficha…" />
      ) : null}
      {erro ? <Alerta>{erro}</Alerta> : null}
      {detalhe ? (
        <>
          <header className="rounded-[22px] border border-[#d7e6f4] bg-[linear-gradient(135deg,#f4f9ff_0%,#ffffff_70%)] p-4 shadow-[0_1px_2px_#18324b08] sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <BotaoVoltar aoVoltar={aoVoltar} botaoRef={voltar} />
              {podeEditar && !editando ? (
                <Button
                  type="button"
                  className="h-8 min-h-8 rounded-full px-3 text-xs"
                  onClick={() => setEditando(true)}
                >
                  <Pencil aria-hidden />
                  Editar ficha
                </Button>
              ) : null}
            </div>
            <div className="flex items-start gap-3 sm:gap-4">
              <span
                className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#eaf3fc] text-brand"
                aria-hidden
              >
                <UserRound className="size-6" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-[0.08em] text-brand">
                  FICHA DA CRIANÇA
                </p>
                <h1 className="mt-1 text-2xl leading-tight font-bold tracking-[-0.4px] text-[#243b56] sm:text-3xl">
                  {detalhe.fullName}
                </h1>
                <p className="mt-2 text-sm text-[#526780]">
                  {detalhe.age} anos na data de referência da edição
                  {matricula?.classroom
                    ? ` · Turma ${matricula.classroom}`
                    : " · Sem turma nesta edição"}
                </p>
                <span
                  className={cn(
                    "mt-3 inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                    chaveSituacao
                      ? tonsSituacao[chaveSituacao]
                      : tonsSituacao.NONE,
                  )}
                >
                  {matricula
                    ? (rotulosSituacao[chaveSituacao ?? "NONE"] ??
                      nomesSituacao[matricula.status] ??
                      matricula.status)
                    : "Sem matrícula nesta edição"}
                </span>
              </div>
            </div>
          </header>
          {editando ? (
            <FormularioFicha
              key={detalhe.id}
              edicaoId={edicao.id}
              detalhe={detalhe}
              aoCancelar={() => setEditando(false)}
              aoSalvar={() => {
                setEditando(false);
                aoAtualizar();
              }}
            />
          ) : (
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <Secao
                icone={<MapPin className="size-4" aria-hidden />}
                titulo="Identificação e endereço"
              >
                <dl className="grid gap-3 text-sm">
                  <div>
                    <dt className="text-xs font-semibold tracking-[0.04em] text-[#7b8ea5]">
                      NASCIMENTO
                    </dt>
                    <dd className="mt-1 text-[#344b65]">
                      {formatarDataBrasileira(detalhe.birthDate)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold tracking-[0.04em] text-[#7b8ea5]">
                      ENDEREÇO
                    </dt>
                    <dd className="mt-1 text-[#344b65]">
                      {temEndereco
                        ? `${[endereco?.street, endereco?.number].filter(Boolean).join(", ")}${endereco?.neighborhood ? ` — ${endereco.neighborhood}` : ""}`
                        : "Endereço não informado."}
                    </dd>
                  </div>
                </dl>
              </Secao>
              <Secao
                icone={<Phone className="size-4" aria-hidden />}
                titulo="Responsáveis"
              >
                {detalhe.guardians.length ? (
                  <ul className="grid gap-2">
                    {detalhe.guardians.map((responsavel) => (
                      <li
                        key={responsavel.id}
                        className="rounded-2xl border border-[#e8eef5] bg-[#f8fbfe] px-3 py-3"
                      >
                        <p className="font-semibold text-[#243b56]">
                          {responsavel.fullName}
                        </p>
                        <p className="mt-0.5 text-sm text-[#526780]">
                          {responsavel.relationship}
                        </p>
                        <p className="mt-2 text-sm text-[#344b65]">
                          Telefone {telefone(responsavel.phone)}
                        </p>
                        {responsavel.secondaryPhone ? (
                          <p className="text-sm text-[#344b65]">
                            Telefone secundário{" "}
                            {telefone(responsavel.secondaryPhone)}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Nenhum responsável vinculado.
                  </p>
                )}
              </Secao>
              <Secao
                className="lg:col-span-2"
                icone={<HeartPulse className="size-4" aria-hidden />}
                titulo="Saúde e cuidados"
              >
                {semCuidados ? (
                  <p className="text-sm text-muted-foreground">
                    Nenhuma restrição, medicamento ou condição neuroatípica
                    registrada.
                  </p>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="grid content-start gap-2">
                      <h3 className="text-xs font-semibold tracking-[0.04em] text-[#7b8ea5]">
                        RESTRIÇÕES
                      </h3>
                      {detalhe.restrictions.length ? (
                        detalhe.restrictions.map((item) => (
                          <p
                            key={item.id}
                            className="rounded-2xl border border-[#e8eef5] bg-[#f8fbfe] px-3 py-2 text-sm text-[#344b65]"
                          >
                            {item.label}
                            {item.notes ? ` — ${item.notes}` : ""}
                          </p>
                        ))
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          Nenhuma restrição registrada.
                        </p>
                      )}
                      {detalhe.neuroatypical ? (
                        <p className="rounded-2xl border border-[#e8eef5] bg-[#f8fbfe] px-3 py-2 text-sm text-[#344b65]">
                          Condição neuroatípica: {detalhe.neuroCondition}
                          {detalhe.neuroNotes ? ` — ${detalhe.neuroNotes}` : ""}
                        </p>
                      ) : detalhe.neuroatypical === false ? (
                        <p className="text-sm text-[#526780]">
                          Sem condição neuroatípica informada.
                        </p>
                      ) : null}
                    </div>
                    <div className="grid content-start gap-2">
                      <h3 className="text-xs font-semibold tracking-[0.04em] text-[#7b8ea5]">
                        MEDICAMENTOS
                      </h3>
                      {detalhe.medications.length ? (
                        detalhe.medications.map((item) => (
                          <article
                            key={item.id}
                            className="rounded-2xl border border-[#e8eef5] bg-[#f8fbfe] px-3 py-2 text-sm text-[#344b65]"
                          >
                            <p className="font-semibold">{item.name}</p>
                            <p className="mt-1 text-[#526780]">
                              Dose {item.dose} · {item.period} · {item.schedule}
                            </p>
                            <p className="mt-1">{item.instructions}</p>
                          </article>
                        ))
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          Nenhum medicamento registrado.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </Secao>
            </div>
          )}
          <div className="grid items-start gap-4">
            <Secao
              icone={<CalendarDays className="size-4" aria-hidden />}
              titulo="Histórico de matrículas"
            >
              {detalhe.history.length ? (
                <ul className="grid gap-2">
                  {detalhe.history.map((item) => {
                    const chave = situacao(item.status);
                    return (
                      <li
                        key={item.edition.id}
                        className="rounded-2xl border border-[#e8eef5] bg-[#f8fbfe] px-3 py-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-[#243b56]">
                            {item.edition.name} {item.edition.year}
                            {item.edition.id === edicao.id
                              ? " · Esta edição"
                              : ""}
                          </p>
                          <span
                            className={cn(
                              "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                              chave ? tonsSituacao[chave] : tonsSituacao.NONE,
                            )}
                          >
                            {rotulosSituacao[chave ?? "NONE"] ??
                              nomesSituacao[item.status] ??
                              item.status}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-[#526780]">
                          {item.classroom
                            ? `Turma ${item.classroom}`
                            : "Sem turma"}
                          {item.attendance.length
                            ? ` · ${item.attendance.length} ${item.attendance.length === 1 ? "presença" : "presenças"}`
                            : ""}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nenhuma matrícula registrada.
                </p>
              )}
            </Secao>
            <Secao
              icone={<ShieldAlert className="size-4" aria-hidden />}
              titulo="Ocorrências"
            >
              {ocorrencias.length ? (
                <ul className="grid gap-2">
                  {ocorrencias.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-2xl border border-[#e8eef5] bg-[#f8fbfe] px-3 py-3 text-sm"
                    >
                      <p className="font-semibold text-[#243b56]">
                        {nomesTipo[item.type as keyof typeof nomesTipo] ??
                          item.type}{" "}
                        ·{" "}
                        {nomesNivel[item.level as keyof typeof nomesNivel] ??
                          item.level}{" "}
                        · {nomesSituacao[item.status] ?? item.status}
                      </p>
                      <p className="mt-1 text-[#526780]">{item.description}</p>
                      <p className="mt-1 text-xs text-[#7b8ea5]">
                        {item.edicao} ·{" "}
                        {formatarDataBrasileira(item.createdAt.slice(0, 10))}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nenhuma ocorrência registrada.
                </p>
              )}
            </Secao>
          </div>
        </>
      ) : null}
    </div>
  );
}
