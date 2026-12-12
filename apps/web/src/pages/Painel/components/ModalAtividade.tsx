import { activityUpdateSchema } from "@colonia/shared";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Alerta } from "@/components/ui/Alerta";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/Campo";
import { AreaTexto, Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { SeletorHorario } from "@/components/ui/SeletorHorario";
import { mensagemDeErro } from "@/lib/erros";
import { rotuloDiaColonia } from "../painel.apresentacao";
import type { AtividadeDia, AtividadeFormulario } from "../painel.types";

type Erros = Partial<Record<keyof AtividadeFormulario, string>>;

function formularioDe(
  atividade: AtividadeDia | null,
  dia: string,
): AtividadeFormulario {
  return {
    date: atividade?.date || dia,
    title: atividade?.title ?? "",
    startTime: atividade?.startTime ?? "",
    endTime: atividade?.endTime ?? "",
    notes: atividade?.notes ?? "",
  };
}

export function ModalAtividade({
  dias,
  dia,
  atividade,
  aoFechar,
  aoSalvar,
}: {
  dias: string[];
  dia: string;
  atividade: AtividadeDia | null;
  aoFechar: () => void;
  aoSalvar: (formulario: AtividadeFormulario) => Promise<void>;
}) {
  const tituloId = useId();
  const descricaoId = useId();
  const dialogo = useRef<HTMLDivElement>(null);
  const envio = useRef(false);
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;
  const [formulario, setFormulario] = useState(() =>
    formularioDe(atividade, dia),
  );
  const [erros, setErros] = useState<Erros>({});
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const editando = Boolean(atividade);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    dialogo.current
      ?.querySelector<HTMLElement>("input, button, textarea")
      ?.focus();
    const aoEscapar = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === "Escape" && !envio.current) fechar.current();
    };
    document.addEventListener("keydown", aoEscapar);
    return () => {
      document.removeEventListener("keydown", aoEscapar);
      anterior?.focus();
    };
  }, []);

  function alterar<K extends keyof AtividadeFormulario>(
    chave: K,
    valor: AtividadeFormulario[K],
  ) {
    setFormulario((atual) => ({ ...atual, [chave]: valor }));
    setErros((atual) => ({ ...atual, [chave]: "" }));
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (envio.current) return;
    const analisado = activityUpdateSchema.safeParse({
      title: formulario.title,
      date: formulario.date,
      startTime: formulario.startTime,
      endTime: formulario.endTime,
      notes: formulario.notes.trim() || null,
    });
    if (!analisado.success) {
      const proximos: Erros = {};
      for (const issue of analisado.error.issues) {
        const campo = issue.path[0];
        if (
          typeof campo === "string" &&
          campo in formulario &&
          !proximos[campo as keyof AtividadeFormulario]
        ) {
          proximos[campo as keyof AtividadeFormulario] = issue.message;
        }
      }
      setErros(proximos);
      setErro(
        analisado.error.issues[0]?.message ?? "Confira os dados da atividade.",
      );
      return;
    }
    envio.current = true;
    setEnviando(true);
    setErro("");
    try {
      await aoSalvar({
        date: analisado.data.date,
        title: analisado.data.title,
        startTime: analisado.data.startTime,
        endTime: analisado.data.endTime,
        notes: analisado.data.notes ?? "",
      });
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
      "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [href], [tabindex]:not([tabindex='-1'])",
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

  const opcoes = dias.map((item) => ({
    valor: item,
    rotulo: rotuloDiaColonia(item)?.completo ?? item,
  }));

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[#162b4666] p-3 sm:items-center"
      onMouseDown={aoFechar}
    >
      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        aria-describedby={descricaoId}
        className="flex max-h-[min(92dvh,44rem)] w-full max-w-xl flex-col overflow-hidden rounded-[28px] border border-[#d5e6f6] bg-[#f4f8fc] text-foreground shadow-[0_24px_60px_#18324b33]"
        onMouseDown={(evento) => evento.stopPropagation()}
        onKeyDown={aoTeclar}
      >
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={salvar}
          noValidate
        >
          <header className="border-b border-[#d7e6f5] bg-[linear-gradient(120deg,#eef6fd,#ffffff_72%)] px-5 py-5 sm:px-6">
            <p className="text-[11px] font-bold tracking-[0.16em] text-brand">
              CRONOGRAMA
            </p>
            <h2
              id={tituloId}
              className="mt-1 text-xl font-bold tracking-[-0.4px] text-[#243b56] sm:text-2xl"
            >
              {editando ? "Editar atividade" : "Adicionar atividade"}
            </h2>
            <p
              id={descricaoId}
              className="mt-1 text-sm leading-relaxed text-[#5d738c]"
            >
              Informe o dia, o nome e os horários de início e término.
            </p>
          </header>
          <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
            <Campo rotulo="Dia da atividade" erro={erros.date}>
              <Seletor
                valor={formulario.date}
                aoMudar={(valor) => alterar("date", valor)}
                opcoes={opcoes}
                obrigatorio
                rotuloAcessivel="Dia da atividade"
              />
            </Campo>
            <Campo rotulo="Nome da atividade" erro={erros.title}>
              <Entrada
                required
                aria-required
                value={formulario.title}
                maxLength={120}
                onChange={(evento) => alterar("title", evento.target.value)}
              />
            </Campo>
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#e2e9f1] bg-white p-3">
              <Campo rotulo="Horário de início" erro={erros.startTime}>
                <SeletorHorario
                  valor={formulario.startTime}
                  aoMudar={(valor) => alterar("startTime", valor)}
                  obrigatorio
                  rotuloAcessivel="Horário de início"
                />
              </Campo>
              <Campo rotulo="Horário de término" erro={erros.endTime}>
                <SeletorHorario
                  valor={formulario.endTime}
                  aoMudar={(valor) => alterar("endTime", valor)}
                  obrigatorio
                  rotuloAcessivel="Horário de término"
                />
              </Campo>
            </div>
            <Campo rotulo="Descrição" erro={erros.notes}>
              <AreaTexto
                value={formulario.notes}
                maxLength={500}
                onChange={(evento) => alterar("notes", evento.target.value)}
              />
            </Campo>
            {erro ? <Alerta>{erro}</Alerta> : null}
          </div>
          <footer className="flex w-full flex-col-reverse gap-2 border-t border-[#e8eef5] bg-white px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={aoFechar}
              disabled={enviando}
            >
              Cancelar
            </Button>
            <Button type="submit" className="w-full" loading={enviando}>
              {editando ? "Salvar alterações" : "Salvar atividade"}
            </Button>
          </footer>
        </form>
      </div>
    </div>
  );
}
