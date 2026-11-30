import type { ReactNode } from "react";

export function Alerta({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-xl border border-destructive bg-card p-3 text-sm text-destructive">{children}</p>;
}
