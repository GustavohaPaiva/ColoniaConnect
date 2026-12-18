import type { ReactNode } from "react";

export function Vazio({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-border bg-card p-4 text-sm text-muted-foreground mt-4">
      {children}
    </p>
  );
}
