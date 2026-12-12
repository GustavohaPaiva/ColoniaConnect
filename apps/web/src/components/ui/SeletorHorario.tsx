import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as TeclaReact,
} from "react";
import { Clock } from "lucide-react";
import { usePosicaoMenu } from "@/hooks/usePosicaoMenu";
import { cn } from "@/lib/utils";
import {
  ajustarHorario,
  horarioValido,
  mascararHorario,
} from "./horarioSeletor";
import { PortalMenu } from "./PortalMenu";

const HORAS = Array.from({ length: 24 }, (_, indice) =>
  String(indice).padStart(2, "0"),
);
const MINUTOS_GRADE = Array.from({ length: 12 }, (_, indice) =>
  String(indice * 5).padStart(2, "0"),
);

function minutosDaGrade(valor: string) {
  const minuto = horarioValido(valor) ? valor.slice(3) : "";
  if (!minuto || MINUTOS_GRADE.includes(minuto)) return MINUTOS_GRADE;
  return [...MINUTOS_GRADE, minuto].sort();
}

type Propriedades = {
  id?: string;
  valor: string;
  aoMudar: (valor: string) => void;
  rotuloAcessivel: string;
  obrigatorio?: boolean;
  className?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
};

export function SeletorHorario({
  id: idInformado,
  valor,
  aoMudar,
  rotuloAcessivel,
  obrigatorio = false,
  className,
  ...acessibilidade
}: Propriedades) {
  const gerado = useId();
  const id = idInformado || gerado;
  const painelId = `${id}-painel`;
  const raiz = useRef<HTMLDivElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const [aberto, setAberto] = useState(false);
  const [focado, setFocado] = useState(false);
  const [texto, setTexto] = useState(valor);
  const invalido =
    acessibilidade["aria-invalid"] === true ||
    acessibilidade["aria-invalid"] === "true";
  const estilo = usePosicaoMenu(aberto, raiz, 440, 320);
  const exibido = focado ? texto : valor;
  const base = horarioValido(exibido)
    ? exibido
    : horarioValido(valor)
      ? valor
      : "";
  const [horaAtual, minutoAtual] = base ? base.split(":") : ["", ""];

  useEffect(() => {
    if (!focado) setTexto(valor);
  }, [focado, valor]);

  useEffect(() => {
    if (!aberto) return;
    const aoPressionarFora = (evento: MouseEvent) => {
      const alvo = evento.target;
      if (!(alvo instanceof Node)) return;
      if (raiz.current?.contains(alvo) || painel.current?.contains(alvo))
        return;
      setAberto(false);
    };
    const aoEscapar = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      evento.preventDefault();
      evento.stopPropagation();
      setAberto(false);
      campo.current?.focus();
    };
    document.addEventListener("mousedown", aoPressionarFora);
    document.addEventListener("keydown", aoEscapar, true);
    return () => {
      document.removeEventListener("mousedown", aoPressionarFora);
      document.removeEventListener("keydown", aoEscapar, true);
    };
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    painel.current
      ?.querySelector<HTMLElement>("[data-hora-ativa='true']")
      ?.scrollIntoView({ block: "center" });
  }, [aberto]);

  function publicar(proximo: string) {
    setTexto(proximo);
    aoMudar(proximo);
  }

  function escolher(hora: string, minuto: string) {
    publicar(`${hora}:${minuto}`);
  }

  function aoDigitar(bruto: string) {
    const proximo = mascararHorario(bruto);
    setTexto(proximo);
    if (horarioValido(proximo)) aoMudar(proximo);
    else if (proximo === "") aoMudar("");
  }

  function aoTeclar(evento: TeclaReact<HTMLInputElement>) {
    if (evento.key !== "ArrowUp" && evento.key !== "ArrowDown") return;
    evento.preventDefault();
    const passo = evento.shiftKey ? 60 : 5;
    const delta = evento.key === "ArrowUp" ? passo : -passo;
    publicar(ajustarHorario(horarioValido(texto) ? texto : valor, delta));
    setAberto(true);
  }

  function aoSair() {
    setFocado(false);
    if (!horarioValido(texto)) setTexto(valor);
  }

  return (
    <div ref={raiz} className={cn("relative w-full", className)}>
      <div
        className={cn(
          "flex h-11 items-center rounded-2xl border bg-card pr-1 pl-2 shadow-[0_1px_2px_#18324b0d] focus-within:border-brand focus-within:shadow-[0_0_0_3px_#287bcd33]",
          invalido
            ? "border-feedback-error focus-within:border-feedback-error focus-within:shadow-[0_0_0_3px_#a1263233]"
            : "border-border",
          aberto && !invalido && "border-brand shadow-[0_0_0_3px_#287bcd33]",
        )}
      >
        <input
          ref={campo}
          id={id}
          value={exibido}
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="done"
          placeholder="--:--"
          aria-label={rotuloAcessivel}
          aria-required={obrigatorio || undefined}
          aria-invalid={invalido || undefined}
          aria-describedby={acessibilidade["aria-describedby"]}
          aria-expanded={aberto}
          aria-controls={painelId}
          aria-haspopup="dialog"
          className="w-full min-w-0 bg-transparent text-center text-base font-semibold tracking-wide text-foreground tabular-nums outline-none placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-[#94a3b8] focus:outline-none focus-visible:outline-none"
          onFocus={() => {
            setFocado(true);
            setTexto(valor);
          }}
          onBlur={aoSair}
          onChange={(evento) => aoDigitar(evento.target.value)}
          onKeyDown={aoTeclar}
        />
        <button
          type="button"
          className="grid size-8 shrink-0 place-items-center rounded-xl text-[#5d738c] hover:bg-[#eaf3fc] hover:text-brand focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
          aria-label={
            aberto
              ? `Fechar seletor de ${rotuloAcessivel}`
              : `Abrir seletor de ${rotuloAcessivel}`
          }
          aria-expanded={aberto}
          aria-controls={painelId}
          onMouseDown={(evento) => evento.preventDefault()}
          onClick={() => setAberto((atual) => !atual)}
        >
          <Clock aria-hidden className="size-4" />
        </button>
      </div>
      {aberto && estilo ? (
        <PortalMenu>
          <div
            ref={painel}
            id={painelId}
            role="dialog"
            aria-label={`Selecionar ${rotuloAcessivel}`}
            style={estilo}
            className="rounded-2xl border border-border bg-card p-3 shadow-[0_12px_32px_#18324b1f]"
            onMouseDown={(evento) => evento.preventDefault()}
          >
            <p
              className={cn(
                "mb-3 text-center text-2xl font-bold tracking-tight tabular-nums",
                base ? "text-[#243b56]" : "text-[#b7c6d6]",
              )}
            >
              {base || "--:--"}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="mb-1.5 text-[11px] font-bold tracking-[0.08em] text-[#6d8298] uppercase">
                  Hora
                </p>
                <div className="grid max-h-52 grid-cols-3 gap-1 overflow-y-auto overscroll-contain pr-0.5">
                  {HORAS.map((hora) => {
                    const ativa = hora === horaAtual;
                    return (
                      <button
                        key={hora}
                        type="button"
                        data-hora-ativa={ativa ? "true" : undefined}
                        className={cn(
                          "h-9 rounded-lg text-sm font-semibold tabular-nums focus-visible:shadow-[inset_0_0_0_2px_#287bcd] focus-visible:outline-none",
                          ativa
                            ? "bg-brand text-white"
                            : "text-[#243b56] hover:bg-[#eaf3fc]",
                        )}
                        aria-pressed={ativa}
                        onClick={() => escolher(hora, minutoAtual || "00")}
                      >
                        {hora}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-bold tracking-[0.08em] text-[#6d8298] uppercase">
                  Minuto
                </p>
                <div className="grid grid-cols-3 gap-1">
                  {minutosDaGrade(base).map((minuto) => {
                    const ativo = minuto === minutoAtual;
                    return (
                      <button
                        key={minuto}
                        type="button"
                        className={cn(
                          "h-9 rounded-lg text-sm font-semibold tabular-nums focus-visible:shadow-[inset_0_0_0_2px_#287bcd] focus-visible:outline-none",
                          ativo
                            ? "bg-brand text-white"
                            : "text-[#243b56] hover:bg-[#eaf3fc]",
                        )}
                        aria-pressed={ativo}
                        onClick={() => {
                          escolher(horaAtual || "08", minuto);
                          setAberto(false);
                          campo.current?.focus();
                        }}
                      >
                        {minuto}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </PortalMenu>
      ) : null}
    </div>
  );
}
