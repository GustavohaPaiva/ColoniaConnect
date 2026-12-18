import { useState } from "react";
import { participationFunctionLabels, roleLabels, type ParticipationFunction } from "@colonia/shared";
import { UsersRound } from "lucide-react";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/Campo";
import { Seletor } from "@/components/ui/Seletor";
import { Vazio } from "@/components/ui/Vazio";
import { mensagemDeErro } from "@/lib/erros";
import { chaveDestino, gruposEquipe, opcoesDestinoEquipe, resumirEquipe, tituloEquipe, vazioEquipe } from "../chamada.apresentacao";
import type { PessoaEquipe, StatusPresenca } from "../chamada.types";

function rotuloFuncao(role: string) {
  return roleLabels[role] ?? participationFunctionLabels[role as ParticipationFunction] ?? role;
}

export function ChamadaEquipe({ papel, pessoas, podeRegistrar, aoMarcar }: {
  papel: string;
  pessoas: PessoaEquipe[];
  podeRegistrar: boolean;
  aoMarcar: (volunteerId: string, status: Exclude<StatusPresenca, null>) => Promise<void>;
}) {
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [destino, setDestino] = useState("");
  const opcoes = opcoesDestinoEquipe(pessoas);
  const destinoAtual = opcoes.some((opcao) => opcao.valor === destino) ? destino : "";
  const visiveis = destinoAtual ? pessoas.filter((pessoa) => chaveDestino(pessoa) === destinoAtual) : pessoas;
  const resumo = resumirEquipe(visiveis);
  const grupos = gruposEquipe(visiveis);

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
      {opcoes.length > 1 ? (
        <div className="mb-4 max-w-md">
          <Campo rotulo="Destino">
            <Seletor valor={destinoAtual} aoMudar={setDestino} rotuloAcessivel="Destino da equipe" opcoes={[{ valor: "", rotulo: "Todos os destinos autorizados" }, ...opcoes]} />
          </Campo>
        </div>
      ) : null}
      {erro ? <div className="mb-4"><Alerta>{erro}</Alerta></div> : null}
      {aviso ? <div className="mb-4"><Aviso>{aviso}</Aviso></div> : null}
      {visiveis.length ? grupos.map((grupo) => (
        <div key={grupo.nome} className="mt-3">
          {grupos.length > 1 ? <h3 className="text-sm font-bold text-[#243b56]">{grupo.nome}</h3> : null}
          <ul className="divide-y divide-[#edf1f6]">
            {grupo.pessoas.map((pessoa) => (
              <li key={`${pessoa.volunteerId}-${chaveDestino(pessoa)}`} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold break-words text-[#243b56]">{pessoa.name}</span>
                  <span className="mt-0.5 block text-sm text-[#6d8298]">{rotuloFuncao(pessoa.role)}</span>
                </span>
                <span className="flex flex-wrap gap-2">
                  <Button type="button" variant={pessoa.status === "PRESENT" ? "default" : "outline"} className="h-9 min-h-9 px-3" aria-pressed={pessoa.status === "PRESENT"} disabled={!podeRegistrar || ocupado === pessoa.volunteerId} onClick={() => void marcar(pessoa, "PRESENT")}>Presente</Button>
                  <Button type="button" variant={pessoa.status === "ABSENT" ? "default" : "outline"} className="h-9 min-h-9 px-3" aria-pressed={pessoa.status === "ABSENT"} disabled={!podeRegistrar || ocupado === pessoa.volunteerId} onClick={() => void marcar(pessoa, "ABSENT")}>Ausente</Button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )) : <Vazio>{destinoAtual ? "Nenhum voluntário neste destino." : vazioEquipe(papel)}</Vazio>}
    </section>
  );
}
