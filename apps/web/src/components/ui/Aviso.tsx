import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Aviso({ children, className }: { children: ReactNode; className?: string }) {
  return <p role="status" className={cn("rounded-xl bg-secondary p-3 text-sm text-[#344b65]", className)}>{children}</p>;
}
