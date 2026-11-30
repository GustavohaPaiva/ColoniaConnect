import type { ReactNode } from "react";
import { AcessoNegado } from "@/components/ui/AcessoNegado";
import { Alerta } from "@/components/ui/Alerta";
import { Carregando } from "@/components/ui/Carregando";

export function EstadoConsulta({ erro, carregando, rotulo, children }: { erro: string; carregando: boolean; rotulo: string; children: ReactNode }) {
  if (carregando) return <Carregando rotulo={rotulo} />;
  if (erro.includes("Acesso indisponível") || erro.includes("não tem acesso")) return <AcessoNegado />;
  return <>{erro && <Alerta>{erro}</Alerta>}{children}</>;
}
