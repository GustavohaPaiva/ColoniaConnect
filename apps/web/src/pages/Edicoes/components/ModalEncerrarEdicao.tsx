import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { LockKeyhole } from "lucide-react";
import { Alerta } from "@/components/ui/Alerta";
import { Button } from "@/components/ui/button";
import { Carregando } from "@/components/ui/Carregando";
import { mensagemDeErro } from "@/lib/erros";
import { useRecurso } from "@/hooks/useRecurso";
import { encerrarEdicao, preverEncerramento } from "../edicoes.api";
import { podeConfirmarEncerramento } from "../edicoes.apresentacao";

export function ModalEncerrarEdicao({
  edicaoId,
  aoFechar,
  aoConcluir,
}: {
  edicaoId: string;
  aoFechar: () => void;
  aoConcluir: () => void;
}) {
  const tituloId = useId();
  const descricaoId = useId();
  const confirmacaoId = useId();
  const dialogo = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const envio = useRef(false);
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;
  const previa = useRecurso(() => preverEncerramento(edicaoId), [edicaoId]);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const liberado = podeConfirmarEncerramento(texto) && Boolean(previa.dados);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    campo.current?.focus();
    const aoEscapar = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === "Escape" && !envio.current) fechar.current();
    };
    document.addEventListener("keydown", aoEscapar);
    return () => {
      document.removeEventListener("keydown", aoEscapar);
      anterior?.focus();
    };
  }, []);

  async function confirmar() {
    if (envio.current || !liberado) return;
    envio.current = true;
    setEnviando(true);
    setErro("");
    try {
      await encerrarEdicao(edicaoId);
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

  const dados = previa.dados;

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
        className="grid max-h-[90vh] w-full max-w-lg gap-4 overflow-y-auto rounded-[24px] border border-[#f0d0d3] bg-white p-5 shadow-[0_24px_60px_#18324b33] sm:p-6"
        onMouseDown={(evento) => evento.stopPropagation()}
        onKeyDown={aoTeclar}
      >
        <div className="flex items-start gap-3">
          <span
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#fdf6f6] text-feedback-error"
            aria-hidden
          >
            <LockKeyhole className="size-4" />
          </span>
          <div>
            <h2
              id={tituloId}
              className="text-lg font-bold tracking-[-0.02em] text-[#243b56]"
            >
              Encerrar {dados ? `${dados.name} ${dados.year}` : "esta edição"}?
            </h2>
            <div
              id={descricaoId}
              className="mt-2 grid gap-2 text-sm leading-relaxed text-[#526780]"
            >
              {previa.carregando && !dados ? (
                <Carregando rotulo="Carregando o resumo…" />
              ) : null}
              {previa.erro ? <Alerta>{previa.erro}</Alerta> : null}
              {dados ? (
                <>
                  <p>
                    {dados.name}, ano {dados.year}. Há {dados.activeAccesses}{" "}
                    {dados.activeAccesses === 1
                      ? "pessoa com acesso ativo"
                      : "pessoas com acesso ativo"}
                    , {dados.classrooms}{" "}
                    {dados.classrooms === 1 ? "turma" : "turmas"} e{" "}
                    {dados.teams} {dados.teams === 1 ? "equipe" : "equipes"}.
                  </p>
                  <p>
                    O encerramento revoga o acesso de todas as pessoas nesta
                    edição, inclusive o da coordenação geral. Sessões abertas
                    deixam de operar esta edição na hora.
                  </p>
                  <p>
                    Crianças, chamadas, diários, financeiro e os demais
                    registros permanecem. As contas e o acesso às outras edições
                    não mudam.
                  </p>
                  {dados.warnings.length ? (
                    <ul className="grid gap-1">
                      {dados.warnings.map((aviso) => (
                        <li key={aviso}>{aviso}</li>
                      ))}
                    </ul>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
        </div>
        <label
          htmlFor={confirmacaoId}
          className="grid gap-2 text-sm font-semibold text-[#344b65]"
        >
          Digite ENCERRAR para confirmar
          <input
            ref={campo}
            id={confirmacaoId}
            value={texto}
            autoComplete="off"
            spellCheck={false}
            disabled={enviando || !dados}
            onChange={(evento) => setTexto(evento.target.value)}
            className="h-11 rounded-xl border border-[#e2e9f1] px-3 text-base font-semibold text-[#243b56] focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none"
          />
        </label>
        {erro ? <Alerta>{erro}</Alerta> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={aoFechar}
            disabled={enviando}
          >
            Manter edição
          </Button>
          <Button
            type="button"
            variant="danger"
            className="w-full"
            loading={enviando}
            disabled={!liberado}
            onClick={confirmar}
          >
            Encerrar edição
          </Button>
        </div>
      </div>
    </div>
  );
}
