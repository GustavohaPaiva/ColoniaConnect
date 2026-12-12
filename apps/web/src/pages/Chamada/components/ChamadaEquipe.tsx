import { useState } from "react";
import { roleLabels } from "@colonia/shared";
import { UsersRound } from "lucide-react";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Button } from "@/components/ui/button";
import { Vazio } from "@/components/ui/Vazio";
import { mensagemDeErro } from "@/lib/erros";
import { gruposEquipe, resumirEquipe, tituloEquipe, vazioEquipe } from "../chamada.apresentacao";
import type { PessoaEquipe, StatusPresenca } from "../chamada.types";

export function ChamadaEquipe({ papel, pessoas, podeRegistrar, aoMarcar }: {
  papel: string;
  pessoas: PessoaEquipe[];
  podeRegistrar: boolean;
  aoMarcar: (volunteerId: string, status: Exclude<StatusPresenca, null>) => Promise<void>;
}) {
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState("");
  const resumo = resumirEquipe(pessoas);
  const grupos = papel === "COORDINATION" ? gruposEquipe(pessoas) : [{ nome: tituloEquipe(papel), pessoas }];

  async function marcar(pessoa: PessoaEquipe, status: Exclude<StatusPresenca, null>) {
    if (pessoa.status === status) return;
    setErro("");
    setAviso("");
    setOcupado(pessoa.volunteerId);
    try {
      await aoMarcar(pessoa.volunteerId, status);
      setAviso("Presença da equipe registrada.");
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      setOcupado("");
    }
  }

  return (
    <section className="rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5" aria-labelledby="chamada-equipe">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand" aria-hidden>
          <UsersRound className="size-5" />
        </span>
        <div>
          <h2 id="chamada-equipe" className="text-lg font-bold tracking-[-0.03em] text-[#243b56]">{tituloEquipe(papel)}</h2>
          <p className="mt-1 text-sm text-[#5d738c]">{resumo.presentes} presentes · {resumo.ausentes} ausentes · {resumo.semMarcacao} sem marcação</p>
        </div>
      </div>
      {erro ? <div className="mb-4"><Alerta>{erro}</Alerta></div> : null}
      {aviso ? <div className="mb-4"><Aviso>{aviso}</Aviso></div> : null}
      {pessoas.length ? grupos.map((grupo) => (
        <div key={grupo.nome} className="mt-3">
          {papel === "COORDINATION" ? <h3 className="text-sm font-bold text-[#243b56]">{grupo.nome}</h3> : null}
          <ul className="divide-y divide-[#edf1f6]">
            {grupo.pessoas.map((pessoa, indice) => (
              <li key={`${pessoa.volunteerId}-${indice}`} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold break-words text-[#243b56]">{pessoa.name}</span>
                  <span className="mt-0.5 block text-sm text-[#6d8298]">{roleLabels[pessoa.role] ?? pessoa.role}</span>
                </span>
                <span className="flex flex-wrap gap-2">
                  <Button type="button" variant={pessoa.status === "PRESENT" ? "default" : "outline"} className="h-9 min-h-9 px-3" aria-pressed={pessoa.status === "PRESENT"} disabled={!podeRegistrar || ocupado === pessoa.volunteerId} onClick={() => void marcar(pessoa, "PRESENT")}>Presente</Button>
                  <Button type="button" variant={pessoa.status === "ABSENT" ? "default" : "outline"} className="h-9 min-h-9 px-3" aria-pressed={pessoa.status === "ABSENT"} disabled={!podeRegistrar || ocupado === pessoa.volunteerId} onClick={() => void marcar(pessoa, "ABSENT")}>Ausente</Button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )) : <Vazio>{vazioEquipe(papel)}</Vazio>}
    </section>
  );
}
