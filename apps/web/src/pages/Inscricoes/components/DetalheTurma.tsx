import { useEffect, useRef, type ReactNode, type Ref } from "react";
import type { ViewerEdition } from "@colonia/shared";
import { participationFunctionLabels, roleLabels, type ParticipationFunction } from "@colonia/shared";
import {
  ArrowLeft,
  School,
  Ticket,
  UserRound,
  Users,
  ClipboardCheck,
} from "lucide-react";
import { AcessoNegado } from "@/components/ui/AcessoNegado";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Carregando } from "@/components/ui/Carregando";
import { Vazio } from "@/components/ui/Vazio";
import { useRecurso } from "@/hooks/useRecurso";
import { ErroApi } from "@/services/api";
import { permite } from "@/lib/permissoes";
import { identificadorValido } from "@/pages/Criancas/criancas.endereco";
import { obterTurma } from "../inscricoes.api";
import {
  ocupacaoTurma,
  rotuloEdicao,
  rotuloFaixa,
  vagasDisponiveis,
} from "../inscricoes.apresentacao";
import { ChamadaDaTurma } from "@/pages/Chamada/components/ChamadaDaTurma";
import { DiarioDaTurma } from "@/pages/Diario/components/DiarioDaTurma";
import { ListaCriancasTurma } from "./ListaCriancasTurma";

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
      Voltar às turmas
    </button>
  );
}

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
    <section className="min-w-0 max-w-full rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5">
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

export function DetalheTurma({
  edicao,
  turmaId,
  dia,
  definirDia,
  aoVoltar,
}: {
  edicao: ViewerEdition;
  turmaId: string;
  dia: string;
  definirDia: (dia: string) => void;
  aoVoltar: () => void;
}) {
  const voltar = useRef<HTMLButtonElement>(null);
  const consulta = useRecurso(() => {
    if (!identificadorValido(turmaId))
      return Promise.reject(new ErroApi(404, "Turma não encontrada."));
    return obterTurma(edicao.id, turmaId).catch((erro: unknown) => {
      if (erro instanceof ErroApi) throw erro;
      throw new Error("Não foi possível comunicar com a API.");
    });
  }, [edicao.id, turmaId]);
  const turma = consulta.dados;
  const negado =
    consulta.erro.includes("Acesso indisponível") ||
    consulta.erro.includes("não tem acesso");
  const ausente = consulta.erro.includes("Turma não encontrada");
  const falha = Boolean(consulta.erro) && !negado && !ausente;
  const podeAbrirFicha = permite(edicao, "children:read");
  const podeRegistrarOcorrencia = !edicao.readOnly && permite(edicao, "occurrences:write");

  useEffect(() => {
    voltar.current?.focus();
  }, [turmaId]);

  const faixa = turma ? rotuloFaixa(turma.minAge, turma.maxAge) : null;
  const vagas = turma
    ? vagasDisponiveis(turma.confirmed, turma.reserved, turma.capacity)
    : 0;
  const ocupacao = turma
    ? ocupacaoTurma(turma.confirmed, turma.reserved, turma.capacity)
    : 0;
  const indicadores = turma
    ? ([
        ["Crianças confirmadas", turma.confirmed],
        ["Vagas disponíveis", vagas],
        ["Reservas", turma.reserved],
        ["Crianças aguardando na fila", turma.waitlisted],
      ] as const)
    : [];

  return (
    <div className="grid gap-4">
      <BotaoVoltar aoVoltar={aoVoltar} botaoRef={voltar} />
      {consulta.carregando && !turma ? (
        <Carregando rotulo="Carregando a turma…" />
      ) : null}
      {negado ? <AcessoNegado /> : null}
      {ausente ? <Vazio>Turma não encontrada.</Vazio> : null}
      {falha ? <Alerta>{consulta.erro}</Alerta> : null}
      {turma && !consulta.erro ? (
        <>
          <header className="relative min-w-0 max-w-full overflow-hidden rounded-[28px] border border-[#d5e6f6] bg-[radial-gradient(ellipse_at_100%_0%,#d7ebfc_0%,transparent_42%),radial-gradient(ellipse_at_0%_120%,#e7f3fd_0%,transparent_46%),linear-gradient(135deg,#f4f9ff_0%,#ffffff_62%)] p-6 shadow-[0_10px_30px_#1c549012] sm:p-8">
            <span
              aria-hidden
              className="pointer-events-none absolute -top-16 -right-8 size-48 rounded-full bg-[#d7ebfc]/80"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute -bottom-24 left-1/3 size-44 rounded-full bg-[#e8f3fd]"
            />
            <div className="relative flex items-start gap-3 sm:gap-4">
              <span
                className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#eaf3fc] text-brand"
                aria-hidden
              >
                <School className="size-6" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold tracking-[0.18em] text-brand">
                  ORGANIZAÇÃO DA COLÔNIA
                </p>
                <h1 className="mt-2 text-[1.85rem] leading-none font-bold tracking-[-0.04em] text-[#243b56] sm:text-4xl">
                  {turma.name}
                </h1>
                <p className="mt-3 text-sm text-[#5d738c]">
                  {rotuloEdicao(edicao.name, edicao.year)}
                </p>
                <ul className="mt-3 flex flex-wrap gap-2">
                  <li className="rounded-full border border-[#d7e6f4] bg-white/80 px-3 py-1 text-xs font-semibold text-[#526780]">
                    Faixa etária: {faixa ?? "Não informada"}
                  </li>
                  <li className="rounded-full border border-[#d7e6f4] bg-white/80 px-3 py-1 text-xs font-semibold text-[#526780]">
                    Capacidade máxima: {turma.capacity}
                  </li>
                  {turma.active === false ? (
                    <li className="rounded-full border border-[#e2e6eb] bg-[#f3f5f7] px-3 py-1 text-xs font-semibold text-[#66707c]">
                      Inativa
                    </li>
                  ) : null}
                </ul>
                {turma.active === false ? <Aviso className="mt-3">Esta turma está inativa e não recebe novas matrículas.</Aviso> : null}
              </div>
            </div>
            <dl className="relative mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {indicadores.map(([rotulo, valor]) => (
                <div
                  key={rotulo}
                  className="rounded-[20px] border border-[#d7e6f4] bg-white/80 px-3 py-3 shadow-[0_8px_24px_#1c54900c]"
                >
                  <dt className="text-[11px] font-semibold text-[#6d8298]">
                    {rotulo}
                  </dt>
                  <dd className="mt-1 text-2xl font-bold tracking-[-0.03em] text-[#243b56]">
                    {valor}
                  </dd>
                </div>
              ))}
            </dl>
            <div
              className="relative mt-4 h-2 overflow-hidden rounded-full bg-white/80"
              role="meter"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(ocupacao)}
              aria-label={`Vagas ocupadas por confirmações e reservas em ${turma.name}`}
            >
              <span
                className="block h-full rounded-full bg-brand"
                style={{ width: `${ocupacao}%` }}
              />
            </div>
          </header>
          {turma.childrenTruncated ? (
            <Aviso>
              A lista mostra as primeiras 500 crianças desta turma, em ordem
              alfabética. Os indicadores de vagas consideram todas as
              matrículas.
            </Aviso>
          ) : null}
          {permite(edicao, "attendance:read") ? (
            <Secao
              icone={<ClipboardCheck className="size-4" aria-hidden />}
              titulo="Chamada da turma"
            >
              <ChamadaDaTurma
                edicao={edicao}
                turmaId={turmaId}
                dia={dia}
                definirDia={definirDia}
              />
            </Secao>
          ) : null}

          <Secao
            icone={<Users className="size-4" aria-hidden />}
            titulo="Crianças da turma"
          >
            <ListaCriancasTurma
              criancas={turma.children}
              edicaoId={edicao.id}
              podeAbrirFicha={podeAbrirFicha}
              podeRegistrarOcorrencia={podeRegistrarOcorrencia}
            />
          </Secao>
          <Secao
            icone={<Ticket className="size-4" aria-hidden />}
            titulo="Informações da turma"
          >
            <dl className="grid gap-2 sm:grid-cols-2">
              <Dado rotulo="Nome da turma" valor={turma.name} />
              <Dado
                rotulo="Edição"
                valor={rotuloEdicao(edicao.name, edicao.year)}
              />
              <Dado rotulo="Faixa etária" valor={faixa ?? "Não informada"} />
              <Dado rotulo="Capacidade" valor={String(turma.capacity)} />
            </dl>
            <div className="mt-4">
              <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-[#243b56]">
                <UserRound className="size-4 text-brand" aria-hidden />
                Responsáveis e monitores
              </h3>
              {turma.staff.length ? (
                <ul className="grid gap-2">
                  {turma.staff.map((pessoa) => (
                    <li
                      key={pessoa.volunteerId}
                      className="rounded-2xl border border-[#e2e9f1] bg-[#f8fbfe] px-3 py-3"
                    >
                      <p className="text-sm font-bold text-[#243b56]">
                        {pessoa.name}
                      </p>
                      <p className="mt-0.5 text-sm text-[#6d8298]">
                        {roleLabels[pessoa.role] ?? participationFunctionLabels[pessoa.role as ParticipationFunction] ?? pessoa.role}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <Vazio>
                  Nenhum responsável ou monitor vinculado a esta turma.
                </Vazio>
              )}
            </div>
          </Secao>

          <DiarioDaTurma edicao={edicao} turmaId={turmaId} dia={dia} />
        </>
      ) : null}
    </div>
  );
}
