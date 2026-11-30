import {
  useEffect,
  useState,
  type FocusEvent,
  type MouseEvent as EventoMouse,
} from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Tent,
  X,
} from "lucide-react";
import { gruposNavegacao, iconesModulo, rotulosModulo } from "@/lib/navegacao";
import { cn } from "@/lib/utils";
import type { IdModulo } from "@/types/pagina";

type PropriedadesBarraLateral = {
  menuAberto: boolean;
  recolhida: boolean;
  modulos: IdModulo[];
  modulo: IdModulo;
  nome: string;
  aoAlternarRecolhimento: () => void;
  aoFecharMenu: () => void;
  aoEscolherModulo: (modulo: IdModulo) => void;
};

type Dica = { rotulo: string; topo: number; esquerda: number };

const transicaoEixo =
  "[transition:top_230ms_cubic-bezier(.22,.61,.36,1),left_230ms_cubic-bezier(.22,.61,.36,1)] motion-reduce:transition-none";

export function BarraLateral({
  menuAberto,
  recolhida,
  modulos,
  modulo,
  nome,
  aoAlternarRecolhimento,
  aoFecharMenu,
  aoEscolherModulo,
}: PropriedadesBarraLateral) {
  const rotulosOcultos = recolhida && !menuAberto;
  const inicial = nome.trim().charAt(0).toLocaleUpperCase("pt-BR");
  const [dica, setDica] = useState<Dica | null>(null);
  const grupoDoModulo =
    gruposNavegacao.find((grupo) => grupo.itens.includes(modulo))?.id ?? null;
  const [grupoAberto, setGrupoAberto] = useState<string | null>(grupoDoModulo);

  useEffect(() => {
    setGrupoAberto(grupoDoModulo);
  }, [modulo, grupoDoModulo]);

  useEffect(() => {
    if (!rotulosOcultos) setDica(null);
  }, [rotulosOcultos]);

  useEffect(() => {
    if (!dica) return;
    const esconder = (evento: Event) => {
      const alvo = evento.target;
      if (
        alvo instanceof Node &&
        document.querySelector("[data-barra]")?.contains(alvo)
      )
        return;
      setDica(null);
    };
    window.addEventListener("scroll", esconder, true);
    window.addEventListener("resize", esconder);
    return () => {
      window.removeEventListener("scroll", esconder, true);
      window.removeEventListener("resize", esconder);
    };
  }, [dica]);

  function mostrarDica(
    evento: EventoMouse<HTMLElement> | FocusEvent<HTMLElement>,
    rotulo: string,
  ) {
    if (!rotulosOcultos || window.matchMedia("(max-width: 767px)").matches)
      return;
    const retangulo = evento.currentTarget.getBoundingClientRect();
    const barra = evento.currentTarget
      .closest("[data-barra]")
      ?.getBoundingClientRect();
    const direita =
      barra && retangulo.right > barra.right + 20
        ? barra.right
        : retangulo.right;
    setDica({
      rotulo,
      topo: Math.min(
        window.innerHeight - 16,
        Math.max(16, retangulo.top + retangulo.height / 2),
      ),
      esquerda: Math.max(8, Math.min(window.innerWidth - 180, direita + 10)),
    });
  }

  function alternarGrupo(id: string) {
    setGrupoAberto((atual) => (atual === id ? null : id));
  }

  function escolher(item: IdModulo) {
    aoEscolherModulo(item);
    aoFecharMenu();
  }

  return (
    <aside
      data-barra
      className={cn(
        "min-w-0 flex-none flex-col self-start overflow-visible border-r border-border bg-white shadow-[inset_0_1px_0_#287bcd38] [transition:width_230ms_cubic-bezier(.22,.61,.36,1)] motion-reduce:transition-none md:sticky md:top-0 md:z-30 md:flex md:h-dvh",
        recolhida
          ? "md:w-[var(--sidebar-collapsed)]"
          : "md:w-[var(--sidebar-expanded)]",
        menuAberto
          ? "max-md:fixed max-md:top-0 max-md:left-0 max-md:z-30 max-md:flex max-md:h-dvh max-md:w-[var(--sidebar-mobile)]"
          : "max-md:hidden",
      )}
    >
      <div
        className={cn(
          "relative shrink-0 border-b border-[#f0f3f7] [transition:height_230ms_cubic-bezier(.22,.61,.36,1)] motion-reduce:transition-none",
          rotulosOcultos ? "h-12 md:h-[84px]" : "h-12",
        )}
      >
        <div
          className={cn(
            "flex h-12 min-w-0 items-center gap-2 overflow-hidden pl-3",
            menuAberto && "max-md:w-[calc(100%-48px)]",
            !rotulosOcultos && "md:pr-12",
          )}
        >
          <span
            className="grid size-8 shrink-0 basis-8 place-items-center rounded-2xl bg-[linear-gradient(145deg,#55a7e9,#246bb3)] text-white shadow-[0_1px_2px_#18324b14,0_3px_8px_#287bcd22]"
            aria-hidden="true"
          >
            <Tent size={18} />
          </span>
          <span className={cn("min-w-0", rotulosOcultos && "sr-only")}>
            <span className="block truncate text-[15px] leading-[1.05] font-[750] tracking-[-0.45px] text-[#24364c]">
              Colônia<span className="text-brand">Connect</span>
            </span>
            <small className="mt-0.5 block truncate text-[8px] leading-[1.2] font-bold tracking-[1.15px] text-[#7c8ca1]">
              GESTÃO DA COLÔNIA
            </small>
          </span>
        </div>
        <button
          type="button"
          className={cn(
            "absolute z-[2] grid size-7 place-items-center rounded-lg border border-[#d7e3ef] bg-white text-[#6d8298] shadow-[0_1px_2px_#18324b14] hover:border-[#c5d7e8] hover:bg-[#f4f8fc] hover:text-[#1f5f9a] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#287bcd] max-md:hidden",
            transicaoEixo,
            rotulosOcultos
              ? "top-12 left-[calc(50%-14px)]"
              : "top-2.5 left-[calc(100%-36px)]",
          )}
          onClick={aoAlternarRecolhimento}
          aria-expanded={!recolhida}
          aria-label={recolhida ? "Expandir navegação" : "Recolher navegação"}
          title={
            rotulosOcultos
              ? undefined
              : recolhida
                ? "Expandir navegação"
                : "Recolher navegação"
          }
          onMouseEnter={(evento) =>
            mostrarDica(
              evento,
              recolhida ? "Expandir navegação" : "Recolher navegação",
            )
          }
          onFocus={(evento) =>
            mostrarDica(
              evento,
              recolhida ? "Expandir navegação" : "Recolher navegação",
            )
          }
          onMouseLeave={() => setDica(null)}
          onBlur={() => setDica(null)}
        >
          {recolhida ? (
            <PanelLeftOpen size={16} />
          ) : (
            <PanelLeftClose size={16} />
          )}
        </button>
        <button
          type="button"
          className="absolute top-1/2 right-2 z-[2] size-9 -translate-y-1/2 place-items-center rounded-[11px] border border-[#e8eef5] bg-white text-[#7389a2] focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#287bcd] max-md:grid md:hidden"
          onClick={aoFecharMenu}
          aria-label="Fechar menu"
        >
          <X size={20} />
        </button>
      </div>
      <nav
        className="min-h-0 flex-[1_1_auto] overflow-x-clip overflow-y-auto [scrollbar-width:thin]"
        aria-label="Módulos"
      >
        <div className="box-border flex w-full min-w-0 max-w-full flex-col gap-1 overflow-hidden px-2 pt-1.5 pb-2 [@media(min-width:768px)_and_(max-height:850px)]:pt-1 [@media(min-width:768px)_and_(max-height:850px)]:pb-1.5">
          {modulos.includes("home") && (
            <BotaoModulo
              item="home"
              ativo={modulo === "home"}
              recolhido={rotulosOcultos}
              aoEscolher={escolher}
              aoMostrarDica={mostrarDica}
              aoEsconderDica={() => setDica(null)}
            />
          )}
          {gruposNavegacao.map((grupo) => {
            const itens = grupo.itens.filter((item) => modulos.includes(item));
            if (!itens.length) return null;
            const aberto = grupoAberto === grupo.id;
            const contemAtivo = itens.includes(modulo);
            const Icone = grupo.icone;
            return (
              <div className="flex min-w-0 flex-col gap-0.5" key={grupo.id}>
                <button
                  type="button"
                  className={cn(
                    "relative flex h-[38px] w-full min-w-0 max-w-full items-center overflow-hidden rounded-2xl border-0 text-left text-[13px] font-[550] focus-visible:shadow-[inset_0_0_0_2px_#287bcd] focus-visible:outline-none",
                    rotulosOcultos
                      ? "justify-center px-0"
                      : "gap-2 pr-2 pl-2.5",
                    contemAtivo
                      ? "bg-[#f3f7fb] text-[#245c91]"
                      : "text-[#6d7c90] hover:bg-[#f6f9fc] hover:text-[#245c91]",
                  )}
                  aria-expanded={aberto}
                  onClick={() => alternarGrupo(grupo.id)}
                  onMouseEnter={(evento) => mostrarDica(evento, grupo.rotulo)}
                  onFocus={(evento) => mostrarDica(evento, grupo.rotulo)}
                  onMouseLeave={() => setDica(null)}
                  onBlur={() => setDica(null)}
                >
                  <Icone
                    size={18}
                    className={cn(
                      "shrink-0",
                      contemAtivo ? "text-[#287bcd]" : "text-[#8c9eb5]",
                    )}
                    aria-hidden="true"
                  />
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate",
                      rotulosOcultos && "sr-only",
                    )}
                  >
                    {grupo.rotulo}
                  </span>
                  <ChevronDown
                    size={16}
                    className={cn(
                      "shrink-0 text-[#8c9eb5] transition-transform duration-200 motion-reduce:transition-none",
                      aberto && "rotate-180",
                      rotulosOcultos && "hidden",
                    )}
                    aria-hidden="true"
                  />
                </button>
                {aberto &&
                  itens.map((item) => (
                    <BotaoModulo
                      key={item}
                      item={item}
                      ativo={modulo === item}
                      recolhido={rotulosOcultos}
                      indentado
                      aoEscolher={escolher}
                      aoMostrarDica={mostrarDica}
                      aoEsconderDica={() => setDica(null)}
                    />
                  ))}
              </div>
            );
          })}
        </div>
      </nav>
      <div className="flex-none overflow-hidden border-t border-[#eef2f7]">
        <div className="relative box-border min-h-[52px] w-full min-w-0">
          <span
            className="absolute top-1/2 left-3 mt-[-16px] grid size-8 place-items-center rounded-full bg-brand text-xs font-bold text-white shadow-[0_1px_2px_#18324b14]"
            role={rotulosOcultos ? "img" : undefined}
            aria-label={rotulosOcultos ? nome : undefined}
            aria-hidden={rotulosOcultos ? undefined : true}
            onMouseEnter={(evento) => mostrarDica(evento, nome)}
            onMouseLeave={() => setDica(null)}
          >
            {inicial}
          </span>
          <div
            className={cn(
              "absolute top-1/2 right-11 left-12 overflow-hidden [transform:translateY(-50%)]",
              rotulosOcultos
                ? "pointer-events-none invisible opacity-0"
                : "opacity-100",
            )}
            aria-hidden={rotulosOcultos || undefined}
          >
            <strong className="block truncate text-[13px] font-[650] text-[#24364c]">
              {nome}
            </strong>
          </div>
          <span
            className={cn(
              "absolute top-1/2 right-2 grid size-8 -translate-y-1/2 cursor-default place-items-center text-[#93a6bb]",
              rotulosOcultos
                ? "pointer-events-none invisible opacity-0"
                : "opacity-100",
            )}
            title={rotulosOcultos ? undefined : "Configurações em breve"}
            aria-hidden={rotulosOcultos || undefined}
            onMouseEnter={(evento) =>
              mostrarDica(evento, "Configurações em breve")
            }
            onMouseLeave={() => setDica(null)}
          >
            <Settings size={16} aria-hidden="true" />
            <span className="sr-only">Configurações em breve</span>
          </span>
        </div>
      </div>
      {dica
        ? createPortal(
            <div
              role="tooltip"
              className="pointer-events-none fixed z-[70] -translate-y-1/2 rounded-xl bg-[#17263d] px-[0.6rem] py-1 text-xs font-semibold whitespace-nowrap text-white shadow-[0_8px_20px_#18324b22]"
              style={{ top: dica.topo, left: dica.esquerda }}
            >
              {dica.rotulo}
            </div>,
            document.body,
          )
        : null}
    </aside>
  );
}

function BotaoModulo({
  item,
  ativo,
  recolhido,
  indentado = false,
  aoEscolher,
  aoMostrarDica,
  aoEsconderDica,
}: {
  item: IdModulo;
  ativo: boolean;
  recolhido: boolean;
  indentado?: boolean;
  aoEscolher: (item: IdModulo) => void;
  aoMostrarDica: (
    evento: EventoMouse<HTMLElement> | FocusEvent<HTMLElement>,
    rotulo: string,
  ) => void;
  aoEsconderDica: () => void;
}) {
  const Icone = iconesModulo[item];
  return (
    <button
      type="button"
      aria-current={ativo ? "page" : undefined}
      className={cn(
        "relative flex h-[38px] w-full min-w-0 max-w-full items-center overflow-hidden rounded-2xl border-0 bg-transparent text-left text-[13px] font-[550] focus-visible:shadow-[inset_0_0_0_2px_#287bcd] focus-visible:outline-none",
        recolhido
          ? "justify-center px-0"
          : indentado
            ? "gap-2 pr-7 pl-8"
            : "gap-2 pr-7 pl-2.5",
        ativo
          ? "bg-[#edf5fd] font-bold text-[#246eb3] hover:bg-[#edf5fd] hover:text-[#246eb3] before:absolute before:top-1/2 before:left-0 before:h-4 before:w-[3px] before:-translate-y-1/2 before:rounded-r-[3px] before:bg-[#287bcd] before:content-['']"
          : "text-[#6d7c90] hover:bg-[#f6f9fc] hover:text-[#245c91]",
      )}
      onClick={() => aoEscolher(item)}
      onMouseEnter={(evento) => aoMostrarDica(evento, rotulosModulo[item])}
      onFocus={(evento) => aoMostrarDica(evento, rotulosModulo[item])}
      onMouseLeave={aoEsconderDica}
      onBlur={aoEsconderDica}
    >
      <Icone
        size={18}
        className={cn(
          "shrink-0",
          ativo ? "text-[#287bcd]" : "text-[#8c9eb5]",
        )}
        aria-hidden="true"
      />
      <span className={cn("min-w-0 flex-1 truncate", recolhido && "sr-only")}>
        {rotulosModulo[item]}
      </span>
      {ativo && !recolhido && (
        <ChevronRight
          size={14}
          className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#287bcd]"
          aria-hidden="true"
        />
      )}
    </button>
  );
}
