import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { usePosicaoMenu } from "@/hooks/usePosicaoMenu";
import {
  DIAS_SEMANA,
  MESES_CURTOS,
  analisarDataIso,
  anoDesabilitado,
  dataDesabilitada,
  formatarDataBrasileira,
  mesDesabilitado,
  formatarIso,
  gradeDoMes,
  hojeIso,
  inicioDaJanela,
  somarDias,
  tituloDoMes,
} from "@/lib/datas";
import { cn } from "@/lib/utils";
import { PortalMenu } from "@/components/ui/PortalMenu";

type Visao = "dias" | "meses" | "anos";

type PropriedadesSeletorData = {
  id?: string;
  valor: string;
  aoMudar: (valor: string) => void;
  minimo?: string;
  maximo?: string;
  obrigatorio?: boolean;
  limpar?: boolean;
  desabilitado?: boolean;
  placeholder?: string;
  comecarEm?: "dias" | "anos";
  rotuloAcessivel?: string;
  className?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
};

export function SeletorData({
  id: idInformado,
  valor,
  aoMudar,
  minimo,
  maximo,
  obrigatorio = false,
  limpar = true,
  desabilitado = false,
  placeholder = "Selecione a data",
  comecarEm = "dias",
  rotuloAcessivel,
  className,
  ...acessibilidade
}: PropriedadesSeletorData) {
  const gerado = useId();
  const id = idInformado || gerado;
  const dialogoId = `${id}-calendario`;
  const gatilho = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const selecionada = analisarDataIso(valor);
  const hoje = hojeIso();
  const podeLimpar = limpar && !obrigatorio && Boolean(selecionada);
  const invalido = acessibilidade["aria-invalid"] === true || acessibilidade["aria-invalid"] === "true";
  const [aberto, setAberto] = useState(false);
  const [visao, setVisao] = useState<Visao>("dias");
  const [ano, setAno] = useState(() => selecionada?.getFullYear() ?? new Date().getFullYear());
  const [mes, setMes] = useState(() => selecionada?.getMonth() ?? new Date().getMonth());
  const [cursor, setCursor] = useState(valor || hoje);
  const [inicioAnos, setInicioAnos] = useState(() => inicioDaJanela(selecionada?.getFullYear() ?? new Date().getFullYear()));
  const estilo = usePosicaoMenu(aberto, gatilho, 400, 288);
  const grade = gradeDoMes(ano, mes);
  const anos = Array.from({ length: 12 }, (_, indice) => inicioAnos + indice);
  const hojeBloqueado = dataDesabilitada(hoje, minimo, maximo);

  function fechar(devolverFoco = true) {
    setAberto(false);
    setVisao("dias");
    if (devolverFoco) gatilho.current?.focus();
  }

  function abrir() {
    if (desabilitado) return;
    const base = selecionada ?? analisarDataIso(comecarEm === "anos" ? `${new Date().getFullYear() - 8}-06-15` : hoje);
    const referencia = base ?? new Date();
    setAno(referencia.getFullYear());
    setMes(referencia.getMonth());
    setCursor(selecionada ? valor : hoje);
    setInicioAnos(inicioDaJanela(referencia.getFullYear()));
    setVisao(comecarEm === "anos" ? "anos" : "dias");
    setAberto(true);
  }

  function confirmar(iso: string) {
    if (dataDesabilitada(iso, minimo, maximo)) return;
    if (iso !== valor) aoMudar(iso);
    fechar();
  }

  function posicionar(iso: string) {
    const data = analisarDataIso(iso);
    if (!data) return;
    setCursor(iso);
    setAno(data.getFullYear());
    setMes(data.getMonth());
  }

  function mudarMes(delta: number) {
    const proximo = new Date(ano, mes + delta, 1);
    const dia = Math.min(analisarDataIso(cursor)?.getDate() ?? 1, new Date(proximo.getFullYear(), proximo.getMonth() + 1, 0).getDate());
    posicionar(formatarIso(new Date(proximo.getFullYear(), proximo.getMonth(), dia)));
  }

  useEffect(() => {
    if (!aberto) return;
    const aoPressionarFora = (evento: MouseEvent) => {
      const alvo = evento.target;
      if (!(alvo instanceof Node)) return;
      if (gatilho.current?.contains(alvo) || painel.current?.contains(alvo)) return;
      fechar(false);
    };
    document.addEventListener("mousedown", aoPressionarFora);
    return () => document.removeEventListener("mousedown", aoPressionarFora);
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    const temporizador = window.setTimeout(() => painel.current?.focus(), 0);
    return () => window.clearTimeout(temporizador);
  }, [aberto, visao]);

  function aoTeclarPainel(evento: KeyboardEvent) {
    if (evento.key === "Tab") {
      fechar(false);
      return;
    }
    if (evento.key === "Escape") {
      evento.preventDefault();
      evento.stopPropagation();
      if (visao === "anos") setVisao("meses");
      else if (visao === "meses") setVisao("dias");
      else fechar();
      return;
    }
    if (visao === "meses") {
      if (evento.key === "ArrowRight") {
        evento.preventDefault();
        if (mes === 11) { setMes(0); setAno((atual) => atual + 1); }
        else setMes((atual) => atual + 1);
      }
      if (evento.key === "ArrowLeft") {
        evento.preventDefault();
        if (mes === 0) { setMes(11); setAno((atual) => atual - 1); }
        else setMes((atual) => atual - 1);
      }
      if (evento.key === "ArrowDown") { evento.preventDefault(); setMes((atual) => Math.min(11, atual + 3)); }
      if (evento.key === "ArrowUp") { evento.preventDefault(); setMes((atual) => Math.max(0, atual - 3)); }
      if (evento.key === "Enter") {
        evento.preventDefault();
        if (!mesDesabilitado(ano, mes, minimo, maximo)) setVisao("dias");
      }
      if (evento.key === "PageDown" || evento.key === "PageUp") {
        evento.preventDefault();
        setAno((atual) => atual + (evento.key === "PageDown" ? 1 : -1));
      }
      return;
    }
    if (visao === "anos") {
      const ir = (proximo: number) => {
        if (proximo < inicioAnos || proximo >= inicioAnos + 12) setInicioAnos(inicioDaJanela(proximo));
        setAno(proximo);
      };
      if (evento.key === "ArrowRight") { evento.preventDefault(); ir(ano + 1); }
      if (evento.key === "ArrowLeft") { evento.preventDefault(); ir(ano - 1); }
      if (evento.key === "ArrowDown") { evento.preventDefault(); ir(ano + 3); }
      if (evento.key === "ArrowUp") { evento.preventDefault(); ir(ano - 3); }
      if (evento.key === "PageDown") { evento.preventDefault(); setInicioAnos((atual) => atual + 12); setAno((atual) => atual + 12); }
      if (evento.key === "PageUp") { evento.preventDefault(); setInicioAnos((atual) => atual - 12); setAno((atual) => atual - 12); }
      if (evento.key === "Enter") {
        evento.preventDefault();
        if (!anoDesabilitado(ano, minimo, maximo)) setVisao("meses");
      }
      return;
    }
    if (evento.key === "ArrowLeft") { evento.preventDefault(); posicionar(somarDias(cursor || hoje, -1)); }
    if (evento.key === "ArrowRight") { evento.preventDefault(); posicionar(somarDias(cursor || hoje, 1)); }
    if (evento.key === "ArrowUp") { evento.preventDefault(); posicionar(somarDias(cursor || hoje, -7)); }
    if (evento.key === "ArrowDown") { evento.preventDefault(); posicionar(somarDias(cursor || hoje, 7)); }
    if (evento.key === "PageUp") { evento.preventDefault(); mudarMes(evento.shiftKey ? -12 : -1); }
    if (evento.key === "PageDown") { evento.preventDefault(); mudarMes(evento.shiftKey ? 12 : 1); }
    if (evento.key === "Home") { evento.preventDefault(); posicionar(somarDias(cursor || hoje, -(analisarDataIso(cursor)?.getDay() ?? 0))); }
    if (evento.key === "End") {
      evento.preventDefault();
      const dia = analisarDataIso(cursor)?.getDay() ?? 0;
      posicionar(somarDias(cursor || hoje, 6 - dia));
    }
    if (evento.key === "Enter" && cursor) {
      evento.preventDefault();
      confirmar(cursor);
    }
  }

  const exibicao = formatarDataBrasileira(valor);
  const rotuloAnterior = visao === "anos" ? "Anos anteriores" : visao === "meses" ? "Ano anterior" : "Mês anterior";
  const rotuloSeguinte = visao === "anos" ? "Próximos anos" : visao === "meses" ? "Próximo ano" : "Próximo mês";

  return (
    <div className={cn("relative min-w-0", className)}>
      {obrigatorio ? <input tabIndex={-1} aria-hidden value={valor} required onChange={() => undefined} className="pointer-events-none absolute h-0 w-0 opacity-0" /> : null}
      <button
        ref={gatilho}
        id={id}
        type="button"
        data-slot="data"
        className="box-border flex w-full min-h-11 cursor-pointer items-center justify-between gap-2 rounded-2xl border border-border bg-card px-3 py-2 text-left text-sm leading-[1.4] font-normal text-foreground shadow-[0_1px_2px_#18324b0d] hover:enabled:border-[#aec8e0] focus:border-brand focus:shadow-[0_0_0_3px_#287bcd33] focus:outline-none focus-visible:border-brand focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none aria-expanded:border-brand aria-expanded:shadow-[0_0_0_3px_#287bcd33] aria-invalid:border-feedback-error aria-invalid:focus:border-feedback-error aria-invalid:focus:shadow-[0_0_0_3px_#a1263233] aria-invalid:focus-visible:border-feedback-error aria-invalid:focus-visible:shadow-[0_0_0_3px_#a1263233] disabled:cursor-not-allowed disabled:bg-[#f8fafc] disabled:text-muted-foreground data-[vazio=true]:text-muted-foreground max-md:min-w-0"
        aria-haspopup="dialog"
        aria-expanded={aberto}
        aria-controls={dialogoId}
        aria-label={rotuloAcessivel}
        aria-invalid={invalido || undefined}
        aria-describedby={acessibilidade["aria-describedby"]}
        aria-required={obrigatorio || undefined}
        disabled={desabilitado}
        data-vazio={exibicao ? undefined : "true"}
        onClick={() => (aberto ? fechar() : abrir())}
        onKeyDown={(evento) => {
          if (desabilitado) return;
          if (evento.key === "ArrowDown" || evento.key === "Enter" || evento.key === " ") {
            evento.preventDefault();
            if (!aberto) abrir();
          } else if (evento.key === "Escape" && aberto) {
            evento.preventDefault();
            fechar();
          }
        }}
      >
        <Calendar aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">{exibicao || placeholder}</span>
        <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none", aberto && "rotate-180")} />
      </button>
      {aberto && estilo ? (
        <PortalMenu>
          <div
            ref={painel}
            id={dialogoId}
            role="dialog"
            aria-label="Calendário"
            tabIndex={-1}
            style={estilo}
            className="overflow-hidden rounded-2xl border border-border bg-card p-3 shadow-[0_12px_32px_#18324b1f]"
            onKeyDown={aoTeclarPainel}
          >
            <div className="mb-3 flex items-center justify-between gap-1">
              <button type="button" className="grid size-8 place-items-center rounded-xl border-0 bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:shadow-[inset_0_0_0_2px_#287bcd] focus-visible:outline-none" aria-label={rotuloAnterior} onClick={() => {
                if (visao === "anos") { setInicioAnos((atual) => atual - 12); setAno((atual) => atual - 12); }
                else if (visao === "meses") setAno((atual) => atual - 1);
                else mudarMes(-1);
              }}><ChevronLeft aria-hidden className="size-4" /></button>
              <button type="button" className="min-w-0 flex-1 truncate rounded-xl px-2 py-1 text-sm font-semibold text-foreground hover:bg-accent focus-visible:shadow-[inset_0_0_0_2px_#287bcd] focus-visible:outline-none disabled:hover:bg-transparent" disabled={visao === "anos"} aria-label={visao === "dias" ? "Escolher mês" : visao === "meses" ? "Escolher ano" : "Intervalo de anos"} onClick={() => setVisao(visao === "dias" ? "meses" : "anos")}>
                {visao === "anos" ? `${anos[0]} – ${anos[11]}` : visao === "meses" ? ano : tituloDoMes(ano, mes)}
              </button>
              <button type="button" className="grid size-8 place-items-center rounded-xl border-0 bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:shadow-[inset_0_0_0_2px_#287bcd] focus-visible:outline-none" aria-label={rotuloSeguinte} onClick={() => {
                if (visao === "anos") { setInicioAnos((atual) => atual + 12); setAno((atual) => atual + 12); }
                else if (visao === "meses") setAno((atual) => atual + 1);
                else mudarMes(1);
              }}><ChevronRight aria-hidden className="size-4" /></button>
            </div>
            {visao === "dias" ? (
              <>
                <div className="mb-1 grid grid-cols-7 gap-1">{DIAS_SEMANA.map((dia) => <span key={dia} className="py-1 text-center text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">{dia}</span>)}</div>
                <div className="grid grid-cols-7 gap-1">
                  {grade.map((iso) => {
                    const data = analisarDataIso(iso);
                    const fora = data ? data.getMonth() !== mes : false;
                    const bloqueado = dataDesabilitada(iso, minimo, maximo);
                    const escolhido = iso === valor;
                    const atual = iso === hoje;
                    const focado = iso === cursor;
                    return (
                      <button key={iso} type="button" disabled={bloqueado} aria-pressed={escolhido} className={cn("flex size-9 items-center justify-center rounded-xl text-sm focus-visible:shadow-[inset_0_0_0_2px_#287bcd] focus-visible:outline-none motion-reduce:transition-none", bloqueado && "cursor-not-allowed text-muted-foreground opacity-35", !bloqueado && !escolhido && "hover:bg-accent", fora && !escolhido && "text-muted-foreground", !fora && !escolhido && "text-foreground", escolhido && "bg-primary font-semibold text-primary-foreground", atual && !escolhido && "bg-secondary font-medium text-brand-dark", focado && "ring-2 ring-brand")} onClick={() => confirmar(iso)}>
                        {data?.getDate()}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : null}
            {visao === "meses" ? (
              <div className="grid grid-cols-3 gap-1.5">
                {MESES_CURTOS.map((rotulo, indice) => {
                  const escolhido = selecionada?.getFullYear() === ano && selecionada.getMonth() === indice;
                  const bloqueado = mesDesabilitado(ano, indice, minimo, maximo);
                  return (
                    <button key={rotulo} type="button" disabled={bloqueado} className={cn("rounded-xl px-2 py-2.5 text-sm capitalize focus-visible:shadow-[inset_0_0_0_2px_#287bcd] focus-visible:outline-none", bloqueado && "cursor-not-allowed opacity-35", escolhido ? "bg-primary font-semibold text-primary-foreground" : indice === mes ? "text-foreground ring-2 ring-brand" : "text-foreground hover:bg-accent", bloqueado && "hover:bg-transparent")} onClick={() => { const dia = Math.min(analisarDataIso(cursor)?.getDate() ?? 1, new Date(ano, indice + 1, 0).getDate()); posicionar(formatarIso(new Date(ano, indice, dia))); setVisao("dias"); }}>
                      {rotulo}
                    </button>
                  );
                })}
              </div>
            ) : null}
            {visao === "anos" ? (
              <div className="grid grid-cols-3 gap-1.5">
                {anos.map((item) => {
                  const escolhido = selecionada?.getFullYear() === item;
                  const bloqueado = anoDesabilitado(item, minimo, maximo);
                  return (
                    <button key={item} type="button" disabled={bloqueado} className={cn("rounded-xl px-2 py-2.5 text-sm focus-visible:shadow-[inset_0_0_0_2px_#287bcd] focus-visible:outline-none", bloqueado && "cursor-not-allowed opacity-35", escolhido ? "bg-primary font-semibold text-primary-foreground" : item === ano ? "text-foreground ring-2 ring-brand" : "text-foreground hover:bg-accent", bloqueado && "hover:bg-transparent")} onClick={() => { setAno(item); setInicioAnos(inicioDaJanela(item)); setVisao("meses"); }}>
                      {item}
                    </button>
                  );
                })}
              </div>
            ) : null}
            {visao === "dias" ? (
              <div className="mt-3 flex gap-1 border-t border-border pt-3">
                {podeLimpar ? <button type="button" className="flex-1 rounded-xl px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:shadow-[inset_0_0_0_2px_#287bcd] focus-visible:outline-none" onClick={() => { if (valor) aoMudar(""); fechar(); }}>Limpar</button> : null}
                {hojeBloqueado ? null : <button type="button" className="flex-1 rounded-xl px-2 py-1.5 text-xs font-semibold text-brand hover:bg-secondary focus-visible:shadow-[inset_0_0_0_2px_#287bcd] focus-visible:outline-none" onClick={() => confirmar(hoje)}>Hoje</button>}
              </div>
            ) : null}
          </div>
        </PortalMenu>
      ) : null}
    </div>
  );
}
