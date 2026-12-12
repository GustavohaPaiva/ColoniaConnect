import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Trash2 } from "lucide-react";
import { Alerta } from "@/components/ui/Alerta";
import { Button } from "@/components/ui/button";
import { mensagemDeErro } from "@/lib/erros";
import { excluirEdicao } from "../edicoes.api";

export function ModalExcluirEdicao({ edicaoId, nome, ano, aoFechar, aoConcluir }: {
  edicaoId: string;
  nome: string;
  ano: number;
  aoFechar: () => void;
  aoConcluir: () => void;
}) {
  const tituloId = useId();
  const descricaoId = useId();
  const confirmacaoId = useId();
  const dialogo = useRef<HTMLDivElement>(null);
  const manter = useRef<HTMLButtonElement>(null);
  const envio = useRef(false);
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;
  const [confirmado, setConfirmado] = useState(false);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    manter.current?.focus();
    const aoEscapar = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === "Escape" && !envio.current) fechar.current();
    };
    document.addEventListener("keydown", aoEscapar);
    return () => {
      document.removeEventListener("keydown", aoEscapar);
      anterior?.focus();
    };
  }, []);

  async function excluir() {
    if (envio.current || !confirmado) return;
    envio.current = true;
    setEnviando(true);
    setErro("");
    try {
      await excluirEdicao(edicaoId);
      aoConcluir();
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      envio.current = false;
      setEnviando(false);
    }
  }

  function aoTeclar(evento: KeyboardEvent<HTMLDivElement>) {
    if (evento.key !== "Tab") return;
    const focaveis = dialogo.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), [href], [tabindex]:not([tabindex='-1'])");
    if (!focaveis?.length) return;
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    if (evento.shiftKey && document.activeElement === primeiro) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && document.activeElement === ultimo) {
      evento.preventDefault();
      primeiro.focus();
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[#162b4666] p-3 sm:items-center"
      onMouseDown={() => { if (!envio.current) aoFechar(); }}
    >
      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        aria-describedby={descricaoId}
        className="grid w-full max-w-lg gap-4 rounded-[24px] border border-[#f0d0d3] bg-white p-5 shadow-[0_24px_60px_#18324b33] sm:p-6"
        onMouseDown={(evento) => evento.stopPropagation()}
        onKeyDown={aoTeclar}
      >
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#fdf6f6] text-feedback-error" aria-hidden>
            <Trash2 className="size-4" />
          </span>
          <div>
            <h2 id={tituloId} className="text-lg font-bold tracking-[-0.02em] text-[#243b56]">
              Excluir {nome} {ano}?
            </h2>
            <div id={descricaoId} className="mt-2 grid gap-2 text-sm leading-relaxed text-[#526780]">
              <p>
                A exclusão só ocorre se esta edição não tiver matrículas, turmas, equipes, atribuições, chamadas, cronograma ou outros registros ligados a ela.
              </p>
              <p>
                Esses registros não são apagados junto. Uma edição encerrada permanece no histórico.
              </p>
            </div>
          </div>
        </div>
        <label htmlFor={confirmacaoId} className="flex items-start gap-2 rounded-2xl border border-[#f0d0d3] bg-[#fdf8f8] px-3 py-3 text-sm text-[#344b65]">
          <input
            id={confirmacaoId}
            type="checkbox"
            className="mt-0.5"
            checked={confirmado}
            disabled={enviando}
            onChange={(evento) => setConfirmado(evento.target.checked)}
          />
          <span>Confirmo que quero excluir {nome} {ano}.</span>
        </label>
        {erro ? <Alerta>{erro}</Alerta> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button ref={manter} type="button" variant="outline" className="w-full" onClick={aoFechar} disabled={enviando}>
            Manter edição
          </Button>
          <Button type="button" variant="danger" className="w-full" loading={enviando} disabled={!confirmado} onClick={excluir}>
            <Trash2 aria-hidden />
            Excluir edição
          </Button>
        </div>
      </div>
    </div>
  );
}
