import { useEffect, useState } from "react";
import type { ViewerEdition } from "@colonia/shared";
import { NotebookPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EstadoConsulta } from "@/components/ui/EstadoConsulta";
import { Vazio } from "@/components/ui/Vazio";
import { useRecurso } from "@/hooks/useRecurso";
import {
  diaDoRelato,
  podeCriarRelato,
  podeVerDiario,
  relatosDoDia,
} from "../diario.apresentacao";
import { criarRelato, listarDiario } from "../diario.api";
import type { RascunhoRelato } from "../diario.types";
import { DetalheRelato } from "./DetalheRelato";
import { FormularioRelato } from "./FormularioRelato";
import { LinhaRelato } from "./LinhaRelato";

const rascunhoInicial: RascunhoRelato = {
  kind: "ACTIVITY",
  title: "",
  body: "",
};

export function DiarioDaTurma({
  edicao,
  turmaId,
  dia,
}: {
  edicao: ViewerEdition;
  turmaId: string;
  dia: string;
}) {
  if (!podeVerDiario(edicao.permissions)) return null;
  return <ConteudoDiario edicao={edicao} turmaId={turmaId} dia={dia} />;
}

function ConteudoDiario({
  edicao,
  turmaId,
  dia,
}: {
  edicao: ViewerEdition;
  turmaId: string;
  dia: string;
}) {
  const [aberto, setAberto] = useState<string | null>(null);
  const [retomar, setRetomar] = useState<string | null>(null);
  const [formularioAberto, setFormularioAberto] = useState(false);
  const consulta = useRecurso(async () => {
    if (!dia) return { date: "", entries: [], turmaId };
    const lista = await listarDiario(edicao.id, turmaId, dia);
    return { ...lista, turmaId };
  }, [edicao.id, turmaId, dia]);
  const podeCriar = podeCriarRelato(
    edicao.permissions,
    edicao.readOnly,
    edicao.operatingDays,
    dia,
  );
  const pacote =
    consulta.dados?.turmaId === turmaId && consulta.dados.date === dia
      ? consulta.dados
      : null;
  const relatos = pacote ? relatosDoDia(pacote.entries, dia) : [];
  const aguardandoDia = Boolean(dia) && !consulta.erro && !pacote;

  useEffect(() => {
    setAberto(null);
    setRetomar(null);
    setFormularioAberto(false);
  }, [dia, turmaId]);

  async function publicar(valor: RascunhoRelato) {
    await criarRelato(edicao.id, turmaId, dia, valor);
    setFormularioAberto(false);
    consulta.recarregar();
  }

  return (
    <section className="rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <span
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand"
            aria-hidden
          >
            <NotebookPen className="size-4" />
          </span>
          <div>
            <h2
              id="diario-turma-titulo"
              className="text-sm font-bold tracking-[-0.2px] text-[#243b56]"
            >
              Diário da Turma
            </h2>
            {dia ? (
              <p className="text-sm text-[#5d738c]">
                Relatos de {diaDoRelato(dia)}
              </p>
            ) : null}
          </div>
        </div>
        {podeCriar ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setFormularioAberto((aberto) => !aberto);
            }}
            className="w-full sm:w-auto mb-4"
          >
            {formularioAberto ? "Fechar" : "Novo relato"}
          </Button>
        ) : null}
      </div>
      {edicao.operatingDays.length === 0 ? (
        <p className="text-sm text-[#5d738c] mt-4">
          Não há dias oficiais de funcionamento cadastrados. A consulta continua
          disponível e nenhum relato novo é gravado.
        </p>
      ) : null}
      {edicao.operatingDays.length > 0 &&
      dia &&
      !edicao.operatingDays.includes(dia) ? (
        <p className="text-sm text-[#5d738c] mt-4">
          Este dia não é um dia oficial de funcionamento. Os relatos já gravados
          continuam visíveis e nenhum relato novo é incluído.
        </p>
      ) : null}
      {formularioAberto && podeCriar ? (
        <FormularioRelato
          key={dia}
          inicial={rascunhoInicial}
          dia={dia}
          rotuloEnvio="Salvar relato"
          aoEnviar={publicar}
          aoCancelar={() => setFormularioAberto(false)}
        />
      ) : null}
      <EstadoConsulta
        erro={consulta.erro}
        carregando={(consulta.carregando && !consulta.dados) || aguardandoDia}
        rotulo="Carregando o diário da turma…"
      >
        {!consulta.erro && relatos.length ? (
          <ul className="grid gap-3">
            {relatos.map((relato) => (
              <li key={relato.id}>
                {aberto === relato.id ? (
                  <DetalheRelato
                    edicaoId={edicao.id}
                    turmaId={turmaId}
                    relatoId={relato.id}
                    podeEscrever={!edicao.readOnly}
                    aoFechar={() => {
                      setRetomar(relato.id);
                      setAberto(null);
                    }}
                    aoAlterar={() => consulta.recarregar()}
                    aoExcluir={() => {
                      setRetomar(null);
                      setAberto(null);
                      consulta.recarregar();
                    }}
                  />
                ) : (
                  <LinhaRelato
                    relato={relato}
                    focar={retomar === relato.id}
                    aoAbrir={() => {
                      setRetomar(null);
                      setAberto(relato.id);
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        ) : null}
        {!consulta.erro && dia && !relatos.length ? (
          <Vazio>Nenhum relato neste dia.</Vazio>
        ) : null}
      </EstadoConsulta>
    </section>
  );
}
