import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Alerta } from "@/components/ui/Alerta";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/Campo";
import { AreaTexto } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { mensagemDeErro } from "@/lib/erros";
import { nomesNivel, nomesTipo } from "@/lib/rotulos";
import { registrarOcorrencia } from "../ocorrencias.api";

const formularioInicial = { type: "BEHAVIOR", level: "GREEN", alertCoordination: false, description: "" };

export function ModalRegistrarOcorrencia({
  edicaoId,
  enrollmentId,
  crianca,
  aoFechar,
  aoConcluir,
}: {
  edicaoId: string;
  enrollmentId: string;
  crianca: string;
  aoFechar: () => void;
  aoConcluir: () => void;
}) {
  const tituloId = useId();
  const descricaoId = useId();
  const dialogo = useRef<HTMLDivElement>(null);
  const envio = useRef(false);
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;
  const [formulario, setFormulario] = useState(formularioInicial);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    dialogo.current?.querySelector<HTMLElement>("button, select, textarea, input")?.focus();
    const aoEscapar = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === "Escape" && !envio.current) fechar.current();
    };
    document.addEventListener("keydown", aoEscapar);
    return () => {
      document.removeEventListener("keydown", aoEscapar);
      anterior?.focus();
    };
  }, []);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (envio.current) return;
    envio.current = true;
    setEnviando(true);
    setErro("");
    try {
      await registrarOcorrencia(edicaoId, { enrollmentId, ...formulario });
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
    const focaveis = dialogo.current?.querySelectorAll<HTMLElement>("button:not(:disabled), select:not(:disabled), textarea:not(:disabled), input:not(:disabled), [href], [tabindex]:not([tabindex='-1'])");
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
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#162b4666] p-3 sm:items-center" onMouseDown={() => { if (!envio.current) aoFechar(); }}>
      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        aria-describedby={descricaoId}
        className="flex max-h-[min(92dvh,40rem)] w-full max-w-xl flex-col overflow-hidden rounded-[28px] border border-[#d5e6f6] bg-[#f4f8fc] text-foreground shadow-[0_24px_60px_#18324b33]"
        onMouseDown={(evento) => evento.stopPropagation()}
        onKeyDown={aoTeclar}
      >
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={salvar}>
          <header className="border-b border-[#d7e6f5] bg-[linear-gradient(120deg,#eef6fd,#ffffff_72%)] px-5 py-5 sm:px-6">
            <p className="text-[11px] font-bold tracking-[0.16em] text-brand">OCORRÊNCIA NESTA EDIÇÃO</p>
            <h2 id={tituloId} className="mt-1 text-xl font-bold tracking-[-0.4px] text-[#243b56] sm:text-2xl">Registrar ocorrência</h2>
            <p id={descricaoId} className="mt-1 text-sm leading-relaxed text-[#5d738c]">
              O registro fica na ficha de <span className="font-semibold text-[#243b56]">{crianca}</span> e nesta edição.
            </p>
          </header>
          <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
            <Campo rotulo="Tipo">
              <Seletor valor={formulario.type} aoMudar={(valor) => setFormulario({ ...formulario, type: valor })} opcoes={Object.entries(nomesTipo).map(([valor, rotulo]) => ({ valor, rotulo }))} />
            </Campo>
            <Campo rotulo="Classificação manual">
              <Seletor valor={formulario.level} aoMudar={(valor) => setFormulario({ ...formulario, level: valor })} opcoes={Object.entries(nomesNivel).map(([valor, rotulo]) => ({ valor, rotulo }))} />
            </Campo>
            <label className="text-xs font-[550] text-[#687f99]">
              <input type="checkbox" checked={formulario.alertCoordination} onChange={(evento) => setFormulario({ ...formulario, alertCoordination: evento.target.checked })} /> Avisar a coordenação geral agora. A cor não faz isso sozinha.
            </label>
            <Campo rotulo="Descrição">
              <AreaTexto value={formulario.description} onChange={(evento) => setFormulario({ ...formulario, description: evento.target.value })} required minLength={5} />
            </Campo>
            {erro ? <Alerta>{erro}</Alerta> : null}
          </div>
          <footer className="flex flex-wrap justify-end gap-2 border-t border-[#d7e6f5] bg-white px-4 py-4 sm:px-5">
            <Button type="button" variant="outline" disabled={enviando} onClick={aoFechar}>Cancelar</Button>
            <Button type="submit" loading={enviando}>Registrar</Button>
          </footer>
        </form>
      </div>
    </div>
  );
}
