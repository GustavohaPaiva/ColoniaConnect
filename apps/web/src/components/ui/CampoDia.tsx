import { Campo } from "@/components/ui/Campo";
import { SeletorData } from "@/components/ui/SeletorData";

export function CampoDia({ valor, minimo, maximo, aoMudar }: { valor: string; minimo: string; maximo: string; aoMudar: (valor: string) => void }) {
  return (
    <Campo rotulo="Dia da colônia">
      <SeletorData valor={valor} minimo={minimo} maximo={maximo} aoMudar={aoMudar} limpar={false} rotuloAcessivel="Dia da colônia" />
    </Campo>
  );
}
