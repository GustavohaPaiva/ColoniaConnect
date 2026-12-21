import { useState } from "react";
import type { VolunteerNote } from "@colonia/shared";
import { Vazio } from "@/components/ui/Vazio";
import { notasMaisRecentes } from "../voluntarios.notas";
import { DetalheNotaVoluntario } from "./DetalheNotaVoluntario";
import { LinhaNotaVoluntario } from "./LinhaNotaVoluntario";

export function HistoricoNotasVoluntario({
  notas,
  vazio,
}: {
  notas: VolunteerNote[];
  vazio: string;
}) {
  const [aberto, setAberto] = useState<string | null>(null);
  const lista = notasMaisRecentes(notas);
  const atual = lista.find((item) => item.id === aberto) ?? null;

  if (!lista.length) return <Vazio>{vazio}</Vazio>;
  if (atual) return <DetalheNotaVoluntario nota={atual} aoFechar={() => setAberto(null)} />;
  return (
    <ul className="grid gap-2">
      {lista.map((nota) => (
        <li key={nota.id}>
          <LinhaNotaVoluntario nota={nota} aoAbrir={() => setAberto(nota.id)} />
        </li>
      ))}
    </ul>
  );
}
