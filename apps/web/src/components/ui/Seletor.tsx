import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, Search } from "lucide-react";
import { filtrarPorRotulo } from "@/lib/busca";
import { usePosicaoMenu } from "@/hooks/usePosicaoMenu";
import { cn } from "@/lib/utils";
import { PortalMenu } from "@/components/ui/PortalMenu";

const LIMIAR_BUSCA = 8;

export type OpcaoSeletor = { valor: string; rotulo: string };

type PropriedadesSeletor = {
  id?: string;
  valor: string;
  aoMudar: (valor: string) => void;
  opcoes: OpcaoSeletor[];
  desabilitado?: boolean;
  obrigatorio?: boolean;
  busca?: boolean;
  placeholder?: string;
  rotuloAcessivel?: string;
  className?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
};

export function Seletor({
  id: idInformado,
  valor,
  aoMudar,
  opcoes,
  desabilitado = false,
  obrigatorio = false,
  busca,
  placeholder = "Selecione…",
  rotuloAcessivel,
  className,
  ...acessibilidade
}: PropriedadesSeletor) {
  const gerado = useId();
  const id = idInformado || gerado;
  const listaId = `${id}-lista`;
  const gatilho = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const campoBusca = useRef<HTMLInputElement>(null);
  const [aberto, setAberto] = useState(false);
  const [consulta, setConsulta] = useState("");
  const [destaque, setDestaque] = useState(0);
  const comBusca = busca ?? opcoes.filter((opcao) => opcao.valor !== "").length > LIMIAR_BUSCA;
  const filtradas = comBusca ? filtrarPorRotulo(opcoes, consulta) : opcoes;
  const indiceAtivo = Math.min(destaque, Math.max(0, filtradas.length - 1));
  const selecionada = opcoes.find((opcao) => opcao.valor === valor);
  const invalido = acessibilidade["aria-invalid"] === true || acessibilidade["aria-invalid"] === "true";
  const estilo = usePosicaoMenu(aberto, gatilho, 320);

  function fechar() {
    setAberto(false);
    setConsulta("");
    setDestaque(0);
  }

  function abrir() {
    if (desabilitado) return;
    setConsulta("");
    const indice = Math.max(0, opcoes.findIndex((opcao) => opcao.valor === valor));
    setDestaque(indice === -1 ? 0 : indice);
    setAberto(true);
  }

  function escolher(proximo: string) {
    if (proximo !== valor) aoMudar(proximo);
    fechar();
    gatilho.current?.focus();
  }

  useEffect(() => {
    if (!aberto) return;
    const aoPressionarFora = (evento: MouseEvent) => {
      const alvo = evento.target;
      if (!(alvo instanceof Node)) return;
      if (gatilho.current?.contains(alvo) || painel.current?.contains(alvo)) return;
      fechar();
    };
    document.addEventListener("mousedown", aoPressionarFora);
    return () => document.removeEventListener("mousedown", aoPressionarFora);
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    const temporizador = window.setTimeout(() => {
      if (comBusca) campoBusca.current?.focus();
      else painel.current?.focus();
    }, 0);
    return () => window.clearTimeout(temporizador);
  }, [aberto, comBusca]);

  useEffect(() => {
    if (!aberto) return;
    painel.current?.querySelector<HTMLElement>('[data-ativa="true"]')?.scrollIntoView({ block: "nearest" });
  }, [aberto, indiceAtivo, consulta]);

  function mover(delta: number) {
    setDestaque((atual) => {
      const limite = filtradas.length - 1;
      if (limite < 0) return 0;
      return Math.min(limite, Math.max(0, atual + delta));
    });
  }

  function aoTeclarLista(evento: KeyboardEvent) {
    if (evento.key === "Escape") {
      evento.preventDefault();
      fechar();
      gatilho.current?.focus();
      return;
    }
    if (evento.key === "Tab") {
      fechar();
      return;
    }
    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      mover(1);
      return;
    }
    if (evento.key === "ArrowUp") {
      evento.preventDefault();
      mover(-1);
      return;
    }
    if (evento.key === "Enter") {
      evento.preventDefault();
      const opcao = filtradas[indiceAtivo];
      if (opcao) escolher(opcao.valor);
    }
  }

  return (
    <div className={cn("relative min-w-0", className)}>
      {obrigatorio ? <input tabIndex={-1} aria-hidden value={valor} required onChange={() => undefined} className="pointer-events-none absolute h-0 w-0 opacity-0" /> : null}
      <button
        ref={gatilho}
        id={id}
        type="button"
        data-slot="seletor"
        role="combobox"
        className="box-border flex w-full min-h-11 cursor-pointer items-center justify-between gap-2 rounded-2xl border border-border bg-card px-3 py-2 text-left text-sm leading-[1.4] font-normal text-foreground shadow-[0_1px_2px_#18324b0d] hover:enabled:border-[#aec8e0] focus:border-brand focus:shadow-[0_0_0_3px_#287bcd33] focus:outline-none focus-visible:border-brand focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none aria-expanded:border-brand aria-expanded:shadow-[0_0_0_3px_#287bcd33] aria-invalid:border-feedback-error aria-invalid:focus:border-feedback-error aria-invalid:focus:shadow-[0_0_0_3px_#a1263233] aria-invalid:focus-visible:border-feedback-error aria-invalid:focus-visible:shadow-[0_0_0_3px_#a1263233] disabled:cursor-not-allowed disabled:bg-[#f8fafc] disabled:text-muted-foreground data-[vazio=true]:text-muted-foreground max-md:min-w-0"
        aria-expanded={aberto}
        aria-haspopup="listbox"
        aria-controls={listaId}
        aria-activedescendant={aberto && filtradas[indiceAtivo] ? `${id}-opcao-${indiceAtivo}` : undefined}
        aria-label={rotuloAcessivel}
        aria-invalid={invalido || undefined}
        aria-describedby={acessibilidade["aria-describedby"]}
        aria-required={obrigatorio || undefined}
        disabled={desabilitado}
        data-vazio={selecionada ? undefined : "true"}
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
        <span className="min-w-0 flex-1 truncate">{selecionada?.rotulo ?? placeholder}</span>
        <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none", aberto && "rotate-180")} />
      </button>
      {aberto && estilo ? (
        <PortalMenu>
          <div ref={painel} id={listaId} role="listbox" tabIndex={-1} aria-activedescendant={filtradas[indiceAtivo] ? `${id}-opcao-${indiceAtivo}` : undefined} style={estilo} className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_12px_32px_#18324b1f]" onKeyDown={aoTeclarLista}>
            {comBusca ? (
              <div className="border-b border-border p-2">
                <div className="relative">
                  <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    ref={campoBusca}
                    value={consulta}
                    aria-label="Buscar"
                    placeholder="Buscar…"
                    className="box-border h-9 min-h-9 w-full rounded-xl border border-border bg-card py-0 pr-3 pl-9 text-sm leading-[1.4] font-normal text-foreground shadow-[0_1px_2px_#18324b0d] placeholder:text-[#94a3b8] hover:enabled:border-[#aec8e0] focus:border-brand focus:shadow-[0_0_0_3px_#287bcd33] focus:outline-none focus-visible:border-brand focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none aria-invalid:border-feedback-error disabled:cursor-not-allowed disabled:bg-[#f8fafc] disabled:text-muted-foreground max-md:min-w-0"
                    onChange={(evento) => { setConsulta(evento.target.value); setDestaque(0); }}
                    onKeyDown={(evento) => {
                      if (evento.key === "ArrowDown") {
                        evento.preventDefault();
                        evento.stopPropagation();
                        painel.current?.focus();
                        return;
                      }
                      aoTeclarLista(evento);
                      if (evento.key === "ArrowUp" || evento.key === "Enter" || evento.key === "Escape" || evento.key === "Tab") evento.stopPropagation();
                    }}
                  />
                </div>
              </div>
            ) : null}
            <ul className="max-h-60 overflow-y-auto overscroll-contain p-1.5">
              {filtradas.length === 0 ? <li className="px-3 py-2 text-sm text-muted-foreground">Nenhum resultado encontrado</li> : filtradas.map((opcao, indice) => {
                const ativa = indice === indiceAtivo;
                const escolhida = opcao.valor === valor;
                return (
                  <li key={`${opcao.valor}-${opcao.rotulo}`} role="presentation">
                    <button
                      id={`${id}-opcao-${indice}`}
                      type="button"
                      role="option"
                      data-ativa={ativa ? "true" : undefined}
                      aria-selected={escolhida}
                      className={cn("flex w-full rounded-xl px-3 py-2 text-left text-sm text-foreground focus-visible:shadow-[inset_0_0_0_2px_#287bcd] focus-visible:outline-none", (ativa || escolhida) && "bg-secondary text-brand-dark")}
                      onMouseEnter={() => setDestaque(indice)}
                      onClick={() => escolher(opcao.valor)}
                    >
                      <span className="min-w-0 whitespace-normal">{opcao.rotulo}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </PortalMenu>
      ) : null}
    </div>
  );
}
