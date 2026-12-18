import { useEffect, useId, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { PortalMenu } from "@/components/ui/PortalMenu";
import { usePosicaoMenu } from "@/hooks/usePosicaoMenu";
import { cn } from "@/lib/utils";

export type ItemMenu = {
  id: string;
  rotulo: string;
  perigo?: boolean;
  aoEscolher: () => void;
};

export function MenuAcoes({ rotulo, itens }: { rotulo: string; itens: ItemMenu[] }) {
  const menuId = useId();
  const gatilho = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const [aberto, setAberto] = useState(false);
  const estilo = usePosicaoMenu(aberto, gatilho, 240, 208);

  useEffect(() => {
    if (!aberto) return;
    const fechar = (evento: MouseEvent) => {
      const alvo = evento.target as Node;
      if (gatilho.current?.contains(alvo) || painel.current?.contains(alvo)) return;
      setAberto(false);
    };
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setAberto(false);
    };
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  return (
    <>
      <button
        ref={gatilho}
        type="button"
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e2e9f1] bg-white px-3 text-xs font-semibold text-[#526780] hover:border-[#b9d4ee] hover:text-brand focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
        aria-label={`Ações de ${rotulo}`}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={menuId}
        onClick={() => setAberto((valor) => !valor)}
      >
        <MoreHorizontal className="size-4" aria-hidden />
        Ações
      </button>
      {estilo ? (
        <PortalMenu>
          <div
            ref={painel}
            id={menuId}
            role="menu"
            aria-label={`Ações de ${rotulo}`}
            style={estilo}
            className="rounded-2xl border border-[#e2e9f1] bg-white p-1 shadow-[0_12px_32px_#18324b1f]"
          >
            {itens.map((item) => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                className={cn(
                  "flex w-full rounded-xl px-3 py-2 text-left text-sm font-semibold hover:bg-[#eaf3fc] focus-visible:bg-[#eaf3fc] focus-visible:outline-none",
                  item.perigo ? "text-feedback-error" : "text-[#243b56]",
                )}
                onClick={() => {
                  setAberto(false);
                  item.aoEscolher();
                }}
              >
                {item.rotulo}
              </button>
            ))}
          </div>
        </PortalMenu>
      ) : null}
    </>
  );
}
