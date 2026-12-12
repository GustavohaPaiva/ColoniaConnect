import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { MESES, MESES_CURTOS } from "@/lib/datas";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  celulasDoMesNoAno,
  podeSelecionarDia,
  rotuloDataCompleta,
  tituloMesEdicao,
} from "../edicoes.apresentacao";

const CABECALHO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;

function nomeMes(indice: number) {
  const nome = MESES[indice] ?? "";
  if (!nome) return "";
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)}`;
}

function abrevMes(indice: number) {
  const nome = MESES_CURTOS[indice] ?? "";
  if (!nome) return "";
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)}`;
}

function mesDaData(iso: string) {
  const indice = Number(iso.slice(5, 7)) - 1;
  return indice >= 0 && indice <= 11 ? indice : null;
}

function mesInicial(ano: number, datas: readonly string[]) {
  for (const iso of [...datas].sort()) {
    if (!iso.startsWith(`${ano}-`)) continue;
    const indice = mesDaData(iso);
    if (indice !== null) return indice;
  }
  const hoje = new Date();
  return hoje.getFullYear() === ano ? hoje.getMonth() : 0;
}

function diaDoMes(iso: string) {
  const dia = Number(iso.slice(8, 10));
  return Number.isFinite(dia) ? dia : iso;
}

function nomeDoDia(iso: string) {
  const rotulo = rotuloDataCompleta(iso);
  return rotulo.split(",")[0] || rotulo;
}

function rotuloExtenso(iso: string) {
  const indice = mesDaData(iso);
  const dia = diaDoMes(iso);
  if (indice === null || typeof dia !== "number")
    return rotuloDataCompleta(iso);
  return `${dia} de ${MESES[indice]}`;
}

function quantidade(total: number, singular: string, plural: string) {
  return `${total} ${total === 1 ? singular : plural}`;
}

function agruparDatas(datas: readonly string[]) {
  const grupos: {
    chave: string;
    titulo: string;
    mes: number | null;
    datas: string[];
  }[] = [];
  for (const iso of [...datas].sort()) {
    const mes = mesDaData(iso);
    const chave = mes === null ? "outras" : String(mes);
    const titulo = mes === null ? "Outras datas" : nomeMes(mes);
    const ultimo = grupos[grupos.length - 1];
    if (!ultimo || ultimo.chave !== chave)
      grupos.push({ chave, titulo, mes, datas: [iso] });
    else ultimo.datas.push(iso);
  }
  return grupos;
}

function comportamentoRolagem(): ScrollBehavior {
  if (typeof window === "undefined") return "auto";
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";
}

function revelarChip(faixa: HTMLElement, ativo: HTMLElement) {
  const margem = 8;
  const inicio = ativo.offsetLeft;
  const fim = inicio + ativo.offsetWidth;
  const visivelAte = faixa.scrollLeft + faixa.clientWidth;
  let destino = faixa.scrollLeft;
  if (inicio < faixa.scrollLeft + margem)
    destino = Math.max(0, inicio - margem);
  else if (fim > visivelAte - margem)
    destino = fim - faixa.clientWidth + margem;
  if (Math.abs(destino - faixa.scrollLeft) < 1) return;
  faixa.scrollTo({ left: destino, behavior: "auto" });
}

export function CalendarioDiasColonia({
  ano,
  selecionados,
  somenteLeitura,
  aoAlternar,
}: {
  ano: number;
  selecionados: readonly string[];
  somenteLeitura?: boolean;
  aoAlternar: (iso: string) => void;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const mesesRef = useRef<HTMLDivElement>(null);
  const peloTeclado = useRef(false);
  const aguardaDatas = useRef(selecionados.length === 0);
  const [mes, setMes] = useState(() => mesInicial(ano, selecionados));
  const selecionadosSet = useMemo(() => new Set(selecionados), [selecionados]);
  const celulas = useMemo(() => celulasDoMesNoAno(ano, mes), [ano, mes]);
  const grupos = useMemo(() => agruparDatas(selecionados), [selecionados]);
  const contagemMes = useMemo(() => {
    const totais = Array.from({ length: 12 }, () => 0);
    for (const iso of selecionados) {
      if (!iso.startsWith(`${ano}-`)) continue;
      const indice = mesDaData(iso);
      if (indice !== null) totais[indice] += 1;
    }
    return totais;
  }, [ano, selecionados]);
  const escolhidosNoMes = celulas.filter(
    (celula) => celula.noMes && selecionadosSet.has(celula.iso),
  ).length;
  const livresNoMes = celulas.filter(
    (celula) =>
      celula.noMes &&
      podeSelecionarDia(celula.iso, ano) &&
      !selecionadosSet.has(celula.iso),
  ).length;

  useEffect(() => {
    if (!aguardaDatas.current || selecionados.length === 0) return;
    aguardaDatas.current = false;
    setMes(mesInicial(ano, selecionados));
  }, [ano, selecionados]);

  useEffect(() => {
    const faixa = mesesRef.current;
    if (!faixa) return;
    const revelar = () => {
      const ativo = faixa.querySelector<HTMLButtonElement>(
        "[data-ativo='true']",
      );
      if (ativo) revelarChip(faixa, ativo);
    };
    revelar();
    const observador = new ResizeObserver(revelar);
    observador.observe(faixa);
    if (peloTeclado.current) {
      peloTeclado.current = false;
      faixa.querySelector<HTMLButtonElement>("[data-ativo='true']")?.focus();
    }
    return () => observador.disconnect();
  }, [mes]);

  function mudarMes(indice: number, trazerCalendario = false) {
    setMes(Math.min(11, Math.max(0, indice)));
    if (!trazerCalendario || typeof window === "undefined") return;
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    raiz.current?.scrollIntoView({
      block: "start",
      behavior: comportamentoRolagem(),
    });
  }

  function moverMesPeloTeclado(indice: number) {
    const proximo = Math.min(11, Math.max(0, indice));
    if (proximo === mes) return;
    peloTeclado.current = true;
    mudarMes(proximo);
  }

  return (
    <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)]">
      <div
        ref={raiz}
        className="min-w-0 scroll-mt-16 rounded-[22px] border border-[#d5e6f6] bg-white p-3 shadow-[0_1px_2px_#18324b08] sm:p-4"
      >
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="size-10 min-h-10 shrink-0 rounded-full px-0"
            aria-label={
              mes === 0
                ? `Janeiro é o início de ${ano}`
                : `Ir para ${nomeMes(mes - 1)}`
            }
            disabled={mes === 0}
            onClick={() => mudarMes(mes - 1)}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <div className="min-w-0 flex-1 text-center">
            <p className="text-[10px] font-bold tracking-[0.12em] text-brand sm:text-[11px]">
              SÁBADOS E DOMINGOS
            </p>
            <p className="mt-0.5 text-lg leading-tight font-bold tracking-[-0.03em] text-[#243b56]">
              {tituloMesEdicao(ano, mes)}
            </p>
            <p className="mt-1 text-xs font-medium text-[#6d8298]">
              {quantidade(escolhidosNoMes, "selecionado", "selecionados")}
              {" · "}
              {quantidade(livresNoMes, "disponível", "disponíveis")}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="size-10 min-h-10 shrink-0 rounded-full px-0"
            aria-label={
              mes === 11
                ? `Dezembro é o fim de ${ano}`
                : `Ir para ${nomeMes(mes + 1)}`
            }
            disabled={mes === 11}
            onClick={() => mudarMes(mes + 1)}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>

        <div
          ref={mesesRef}
          role="group"
          aria-label={`Meses de ${ano}`}
          className="relative mt-3 flex min-w-0 gap-1.5 overflow-x-auto overscroll-x-contain px-0.5 py-1 [overflow-anchor:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {Array.from({ length: 12 }, (_, indice) => {
            const ativo = indice === mes;
            const total = contagemMes[indice] ?? 0;
            return (
              <button
                key={indice}
                type="button"
                data-mes={indice}
                data-ativo={ativo ? "true" : undefined}
                aria-current={ativo ? "true" : undefined}
                aria-label={`${nomeMes(indice)} de ${ano}${total ? `, ${quantidade(total, "selecionado", "selecionados")}` : ""}`}
                onClick={() => mudarMes(indice)}
                onKeyDown={(evento) => {
                  if (evento.key === "ArrowRight") {
                    evento.preventDefault();
                    moverMesPeloTeclado(indice + 1);
                  } else if (evento.key === "ArrowLeft") {
                    evento.preventDefault();
                    moverMesPeloTeclado(indice - 1);
                  } else if (evento.key === "Home") {
                    evento.preventDefault();
                    moverMesPeloTeclado(0);
                  } else if (evento.key === "End") {
                    evento.preventDefault();
                    moverMesPeloTeclado(11);
                  }
                }}
                className={cn(
                  "inline-flex h-10 min-w-12 shrink-0 items-center justify-center gap-1 rounded-full px-3 text-xs font-bold focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none",
                  ativo && "bg-brand text-white shadow-[0_6px_14px_#287bcd33]",
                  !ativo &&
                    total > 0 &&
                    "bg-[#eaf3fc] text-brand-dark ring-1 ring-[#b9d4ee] hover:ring-brand",
                  !ativo &&
                    total === 0 &&
                    "bg-[#f8fbfe] text-[#6d8298] ring-1 ring-[#e2e9f1] hover:text-[#344b65] hover:ring-[#aec8e0]",
                )}
              >
                {abrevMes(indice)}
                {total > 0 ? (
                  <span
                    className={cn(
                      "grid min-w-4 place-items-center rounded-full px-1 text-[10px] leading-4 font-bold",
                      ativo ? "bg-white/25 text-white" : "bg-white text-brand",
                    )}
                  >
                    {total}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="relative mx-auto mt-3 w-full">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 grid grid-cols-7 grid-rows-1 gap-1 sm:gap-1.5"
          >
            {CABECALHO.map((dia, indice) => (
              <span
                key={dia}
                className={
                  indice === 0 || indice === 6
                    ? "rounded-[20px] bg-[#eaf3fc]"
                    : undefined
                }
              />
            ))}
          </div>
          <div
            role="group"
            aria-label={`Dias de ${tituloMesEdicao(ano, mes)}`}
            className="relative grid grid-cols-7 gap-1 sm:gap-1.5"
          >
            {CABECALHO.map((dia, indice) => {
              const fim = indice === 0 || indice === 6;
              return (
                <span
                  key={dia}
                  className={cn(
                    "flex items-center justify-center py-1.5 text-[11px] font-bold",
                    fim ? "text-brand" : "text-[#8ea0b3]",
                  )}
                >
                  {dia}
                </span>
              );
            })}
            {celulas.map((celula) => {
              if (!celula.noMes)
                return <span key={`${celula.iso}-fora`} aria-hidden />;
              const selecionavel = podeSelecionarDia(celula.iso, ano);
              const marcado = selecionadosSet.has(celula.iso);
              const dia = diaDoMes(celula.iso);
              const estado = marcado
                ? "selecionado"
                : selecionavel
                  ? "disponivel"
                  : "indisponivel";
              const rotulo = rotuloDataCompleta(celula.iso);
              return (
                <button
                  key={celula.iso}
                  type="button"
                  disabled={!selecionavel || somenteLeitura}
                  aria-pressed={marcado}
                  aria-label={
                    estado === "selecionado"
                      ? `${rotulo}, selecionado`
                      : estado === "disponivel"
                        ? `${rotulo}, disponível`
                        : `${rotulo}, indisponível`
                  }
                  title={
                    selecionavel
                      ? undefined
                      : "Somente sábados e domingos desta edição"
                  }
                  onClick={() =>
                    selecionavel && !somenteLeitura && aoAlternar(celula.iso)
                  }
                  className={cn(
                    "relative flex aspect-square items-center justify-center rounded-xl text-sm font-bold tabular-nums transition-colors focus-visible:z-10 focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none disabled:opacity-100",
                    estado === "indisponivel" &&
                      "cursor-not-allowed text-[#7d90a4]",
                    estado === "disponivel" &&
                      "bg-white text-brand-dark shadow-[inset_0_0_0_1.5px_#8ebbe0] hover:enabled:bg-[#f4f9ff] hover:enabled:shadow-[inset_0_0_0_1.5px_#287bcd]",
                    estado === "selecionado" &&
                      "bg-brand text-white shadow-[0_8px_16px_#287bcd33]",
                  )}
                >
                  {dia}
                </button>
              );
            })}
          </div>
        </div>

        <ul className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11px] font-semibold text-[#6d8298]">
          <li className="inline-flex items-center gap-1.5">
            <span
              className="size-3.5 rounded-md bg-white shadow-[inset_0_0_0_1.5px_#8ebbe0]"
              aria-hidden
            />
            Disponível
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span
              className="size-3.5 rounded-md bg-brand shadow-[0_4px_8px_#287bcd33]"
              aria-hidden
            />
            Selecionado
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span
              className="size-3.5 rounded-md border border-[#e2e9f1] bg-[#f4f7fa]"
              aria-hidden
            />
            Indisponível
          </li>
        </ul>
      </div>

      <aside className="min-w-0 rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#243b56]">
              Datas selecionadas
            </h3>
            <p className="mt-1 text-xs text-[#6d8298]">
              Em ordem cronológica, no ano {ano}
            </p>
          </div>
          <span className="rounded-full bg-[#eaf3fc] px-2.5 py-1 text-xs font-bold text-brand tabular-nums">
            {selecionados.length}
          </span>
        </div>
        {grupos.length ? (
          <div className="mt-4 grid gap-4 lg:max-h-[32rem] lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
            {grupos.map((grupo) => {
              const indiceMes = grupo.mes;
              return (
                <section key={grupo.chave} aria-label={grupo.titulo}>
                  {indiceMes === null ? (
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h4 className="text-[11px] font-bold tracking-[0.08em] text-[#6d8298] uppercase">
                        {grupo.titulo}
                      </h4>
                      <span className="text-[11px] font-bold text-brand tabular-nums">
                        {grupo.datas.length}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="mb-2 flex w-full items-center justify-between gap-2 rounded-xl px-1 py-1 text-left hover:bg-[#f8fbfe] focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
                      aria-label={`Mostrar ${grupo.titulo} de ${ano} no calendário`}
                      onClick={() => mudarMes(indiceMes, true)}
                    >
                      <span className="text-[11px] font-bold tracking-[0.08em] text-[#6d8298] uppercase">
                        {grupo.titulo}
                      </span>
                      <span className="rounded-full bg-[#eaf3fc] px-2 py-0.5 text-[10px] font-bold text-brand tabular-nums">
                        {grupo.datas.length}
                      </span>
                    </button>
                  )}
                  <ul className="grid gap-1.5">
                    {grupo.datas.map((iso) => {
                      const nome = nomeDoDia(iso);
                      const domingo = nome === "Domingo";
                      const sabado = nome === "Sábado";
                      return (
                        <li
                          key={iso}
                          className="flex items-center gap-1 rounded-2xl border border-[#e2e9f1] bg-[#f8fbfe] p-1.5"
                        >
                          <button
                            type="button"
                            className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-1 py-0.5 text-left focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
                            aria-label={`Mostrar ${rotuloDataCompleta(iso)} no calendário`}
                            onClick={() => {
                              const indice = mesDaData(iso);
                              if (indice !== null) mudarMes(indice, true);
                            }}
                          >
                            <span
                              className={cn(
                                "grid size-11 shrink-0 place-items-center rounded-xl text-sm font-bold text-white tabular-nums",
                                domingo
                                  ? "bg-brand-dark"
                                  : sabado
                                    ? "bg-brand"
                                    : "bg-[#5d738c]",
                              )}
                            >
                              {diaDoMes(iso)}
                            </span>
                            <span className="min-w-0">
                              <span className="block text-sm font-bold text-[#243b56]">
                                {nome}
                              </span>
                              <span className="block text-xs text-[#6d8298]">
                                {rotuloExtenso(iso)}
                              </span>
                            </span>
                          </button>
                          {!somenteLeitura ? (
                            <button
                              type="button"
                              className="grid size-11 shrink-0 place-items-center rounded-xl text-[#6d8298] hover:bg-white hover:text-feedback-error focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
                              aria-label={`Remover ${rotuloDataCompleta(iso)}`}
                              onClick={() => aoAlternar(iso)}
                            >
                              <X className="size-4" aria-hidden />
                            </button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        ) : (
          <div className="mt-4 rounded-2xl border border-dashed border-[#d5e2ef] bg-[#f8fbfe] px-4 py-8 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-[#eaf3fc] text-brand">
              <CalendarDays className="size-5" aria-hidden />
            </span>
            <p className="mt-3 text-sm font-bold text-[#243b56]">
              {somenteLeitura
                ? "Nenhum dia configurado"
                : "Nenhuma data selecionada"}
            </p>
            <p className="mt-1 text-sm text-[#6d8298]">
              {somenteLeitura
                ? "Esta edição ainda não tem dias de funcionamento."
                : "Escolha os sábados e domingos destacados no calendário."}
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
