import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type AtributosControle = {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
};

export function Campo({ rotulo, descricao, erro, children, className }: {
  rotulo: string;
  descricao?: string;
  erro?: string;
  children: ReactNode;
  className?: string;
}) {
  const baseId = useId();
  const idDescricao = descricao ? `${baseId}-descricao` : undefined;
  const idErro = erro ? `${baseId}-erro` : undefined;
  const descritoPor = [idDescricao, idErro].filter(Boolean).join(" ") || undefined;
  let idControle = baseId;
  let conteudo = children;

  if (isValidElement<AtributosControle>(children)) {
    idControle = children.props.id || baseId;
    const anterior = children.props["aria-describedby"];
    conteudo = cloneElement(children as ReactElement<AtributosControle>, {
      id: idControle,
      "aria-invalid": erro ? true : children.props["aria-invalid"],
      "aria-describedby": [anterior, descritoPor].filter(Boolean).join(" ") || undefined,
    });
  }

  return (
    <div className={cn("campo grid min-w-0 gap-1.5", className)}>
      <label className="text-xs leading-[1.3] font-[550] text-[#687f99]" htmlFor={idControle}>{rotulo}</label>
      {conteudo}
      {descricao ? <p id={idDescricao} className="text-sm text-muted-foreground">{descricao}</p> : null}
      {erro ? <p id={idErro} role="alert" className="text-sm font-medium text-feedback-error">{erro}</p> : null}
    </div>
  );
}
