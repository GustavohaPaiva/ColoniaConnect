import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { UserX } from "lucide-react";
import { Alerta } from "@/components/ui/Alerta";
import { Button } from "@/components/ui/button";
import { mensagemDeErro } from "@/lib/erros";
import { conferirExclusaoVoluntario, excluirVoluntario } from "../voluntarios.api";

export function ModalExcluirVoluntario({
  voluntarioId,
  nome,
  aoFechar,
  aoConcluir,
}: {
  voluntarioId: string;
  nome: string;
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
  const [motivos, setMotivos] = useState<string[]>([]);
  const [permitido, setPermitido] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    manter.current?.focus();
    const aoEscapar = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === "Escape" && !envio.current) fechar.current();
    };
    document.addEventListener("keydown", aoEscapar);
    conferirExclusaoVoluntario(voluntarioId)
      .then((resultado) => {
        setPermitido(resultado.allowed);
        setMotivos(resultado.reasons);
      })
      .catch((motivo) => setErro(mensagemDeErro(motivo)))
      .finally(() => setCarregando(false));
    return () => {
      document.removeEventListener("keydown", aoEscapar);
      anterior?.focus();
    };
  }, [voluntarioId]);

  async function excluir() {
    if (envio.current || !confirmado || !permitido) return;
    envio.current = true;
    setEnviando(true);
    setErro("");
    try {
      await excluirVoluntario(voluntarioId);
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
    const focaveis = dialogo.current?.querySelectorAll<HTMLElement>(
      "button:not(:disabled), input:not(:disabled), [href], [tabindex]:not([tabindex='-1'])",
    );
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
      onMouseDown={() => {
        if (!envio.current) aoFechar();
      }}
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
            <UserX className="size-4" />
          </span>
          <div>
            <h2 id={tituloId} className="text-lg font-bold tracking-[-0.02em] text-[#243b56]">
              Excluir {nome} do sistema?
            </h2>
            <div id={descricaoId} className="mt-2 grid gap-2 text-sm leading-relaxed text-[#526780]">
              <p>
                A exclusão definitiva vale só para cadastro sem conta, sem vínculos e sem histórico.
                Observações, ocorrências, participações e demais registros operacionais permanecem preservados.
              </p>
            </div>
          </div>
        </div>
        {carregando ? <p className="text-sm text-[#526780]">Conferindo vínculos deste cadastro…</p> : null}
        {!carregando && motivos.length ? (
          <div className="rounded-2xl border border-[#f0d0d3] bg-[#fdf8f8] px-3 py-3 text-sm text-[#344b65]">
            {motivos.map((motivo) => <p key={motivo}>{motivo}</p>)}
          </div>
        ) : null}
        {permitido ? (
          <label
            htmlFor={confirmacaoId}
            className="flex items-start gap-2 rounded-2xl border border-[#f0d0d3] bg-[#fdf8f8] px-3 py-3 text-sm text-[#344b65]"
          >
            <input
              id={confirmacaoId}
              type="checkbox"
              className="mt-0.5"
              checked={confirmado}
              disabled={enviando}
              onChange={(evento) => setConfirmado(evento.target.checked)}
            />
            <span>Confirmo a exclusão de {nome} do sistema.</span>
          </label>
        ) : null}
        {erro ? <Alerta>{erro}</Alerta> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button ref={manter} type="button" variant="outline" className="w-full" onClick={aoFechar} disabled={enviando}>
            Manter cadastro
          </Button>
          <Button
            type="button"
            variant="danger"
            className="w-full"
            loading={enviando}
            disabled={!confirmado || !permitido || carregando}
            onClick={excluir}
          >
            <UserX aria-hidden />
            Excluir voluntário
          </Button>
        </div>
      </div>
    </div>
  );
}
