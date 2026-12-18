import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Alerta } from "@/components/ui/Alerta";
import { Button } from "@/components/ui/button";
import { EstadoConsulta } from "@/components/ui/EstadoConsulta";
import { useRecurso } from "@/hooks/useRecurso";
import {
  classesAcoesRelato,
  diaDoRelato,
  horarioRelato,
  resumoRelato,
} from "../diario.apresentacao";
import { alterarRelato, excluirRelato, obterRelato } from "../diario.api";
import type { RascunhoRelato } from "../diario.types";
import { FormularioRelato } from "./FormularioRelato";

export function DetalheRelato({
  edicaoId,
  turmaId,
  relatoId,
  podeEscrever,
  aoFechar,
  aoAlterar,
  aoExcluir,
}: {
  edicaoId: string;
  turmaId: string;
  relatoId: string;
  podeEscrever: boolean;
  aoFechar: () => void;
  aoAlterar: () => void;
  aoExcluir: () => void;
}) {
  const voltar = useRef<HTMLButtonElement>(null);
  const confirmacaoId = useId();
  const [editando, setEditando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [erroAcao, setErroAcao] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const consulta = useRecurso(
    () => obterRelato(edicaoId, turmaId, relatoId),
    [edicaoId, turmaId, relatoId],
  );
  const relato = consulta.dados;

  useEffect(() => {
    voltar.current?.focus();
  }, [relatoId]);

  async function excluir() {
    setErroAcao("");
    setOcupado(true);
    try {
      await excluirRelato(edicaoId, turmaId, relatoId);
      aoExcluir();
    } catch (motivo) {
      setErroAcao(
        motivo instanceof Error
          ? motivo.message
          : "Não foi possível excluir o relato.",
      );
      setOcupado(false);
    }
  }

  async function salvar(valor: RascunhoRelato) {
    await alterarRelato(edicaoId, turmaId, relatoId, valor);
    setEditando(false);
    consulta.recarregar();
    aoAlterar();
  }

  const resumo = relato ? resumoRelato(relato) : null;
  const podeEditar = Boolean(podeEscrever && relato?.editable);
  const podeExcluir = Boolean(podeEscrever && relato?.deletable);

  return (
    <article
      className="grid gap-3 rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5"
      aria-labelledby={`relato-${relatoId}`}
    >
      <button
        ref={voltar}
        type="button"
        onClick={aoFechar}
        aria-expanded
        className="inline-flex h-8 w-fit items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-[#526780] hover:bg-[#eaf3fc] hover:text-brand focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Recolher relato
      </button>
      <EstadoConsulta
        erro={consulta.erro}
        carregando={consulta.carregando && !relato}
        rotulo="Carregando o relato…"
      >
        {relato && resumo ? (
          <div className="grid gap-4">
            <header className="grid gap-2">
              {resumo.retirado ? (
                <span className="w-fit rounded-full border border-[#d7e6f4] bg-[#f8fbfe] px-2.5 py-1 text-xs font-semibold text-[#526780]">
                  Retirado
                </span>
              ) : null}
              {relato.body.trim().startsWith(relato.title.trim()) ? (
                <h3 id={`relato-${relatoId}`} className="sr-only">
                  {resumo.titulo}
                </h3>
              ) : (
                <h3
                  id={`relato-${relatoId}`}
                  className="text-lg font-bold tracking-[-0.03em] break-words text-[#243b56]"
                >
                  {resumo.titulo}
                </h3>
              )}
              <p className="text-sm text-[#5d738c]">
                Dia da colônia: {diaDoRelato(relato.date)}. Registrado por{" "}
                {resumo.autor}
              </p>
            </header>
            {erroAcao ? <Alerta>{erroAcao}</Alerta> : null}
            {editando ? (
              <FormularioRelato
                inicial={{
                  kind: relato.kind,
                  title: relato.title,
                  body: relato.body,
                }}
                rotuloEnvio="Salvar alterações"
                aoEnviar={salvar}
                aoCancelar={() => setEditando(false)}
              />
            ) : (
              <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-[#243b56]">
                {relato.body}
              </p>
            )}
            {podeEditar || podeExcluir ? (
              <div className="flex flex-col gap-2">
                {podeEditar && !editando ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setConfirmar(false);
                      setEditando(true);
                    }}
                    className="w-full"
                  >
                    Editar relato
                  </Button>
                ) : null}
                {podeExcluir && !confirmar ? (
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => {
                      setEditando(false);
                      setConfirmar(true);
                    }}
                    className="w-full"
                  >
                    Excluir relato
                  </Button>
                ) : null}
                {confirmar ? (
                  <div
                    className="grid gap-2 rounded-2xl border border-[#f0d0d3] bg-[#fdf8f8] p-3"
                    role="group"
                    aria-labelledby={confirmacaoId}
                  >
                    <p id={confirmacaoId} className="text-sm text-[#243b56]">
                      Excluir este relato? A informação sai do diário e não pode
                      ser recuperada.
                    </p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Button
                        type="button"
                        variant="danger"
                        loading={ocupado}
                        onClick={() => void excluir()}
                        className="w-full"
                      >
                        Excluir relato
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={ocupado}
                        onClick={() => setConfirmar(false)}
                        className="w-full"
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </EstadoConsulta>
    </article>
  );
}
