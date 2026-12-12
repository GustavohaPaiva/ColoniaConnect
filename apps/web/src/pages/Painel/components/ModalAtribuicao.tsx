import {
  prayerMomentLabels,
  prayerMoments,
  presentationAssignmentSchema,
  presentationKindLabels,
  type PresentationAssignmentInput,
  type PresentationKind,
} from "@colonia/shared";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Alerta } from "@/components/ui/Alerta";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/Campo";
import { Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { mensagemDeErro } from "@/lib/erros";
import { rotuloDiaColonia } from "../painel.apresentacao";
import type { AtribuicaoApresentacao, TurmaPainel } from "../painel.types";

type Erros = Partial<Record<"date" | "prayerMoment" | "classroomId" | "freeResponsible" | "modo", string>>;

export function ModalAtribuicao({
  kind,
  dias,
  dia,
  turmas,
  atribuicao,
  aoFechar,
  aoSalvar,
}: {
  kind: PresentationKind;
  dias: string[];
  dia: string;
  turmas: TurmaPainel[];
  atribuicao: AtribuicaoApresentacao | null;
  aoFechar: () => void;
  aoSalvar: (atribuicao: PresentationAssignmentInput) => Promise<void>;
}) {
  const tituloId = useId();
  const descricaoId = useId();
  const dialogo = useRef<HTMLDivElement>(null);
  const envio = useRef(false);
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;
  const oracao = kind === "PRAYER";
  const editando = Boolean(atribuicao);
  const [data, setData] = useState(atribuicao?.date || dia);
  const [momento, setMomento] = useState(atribuicao?.prayerMoment ?? "");
  const [modo, setModo] = useState<"turma" | "livre">(atribuicao?.freeResponsible ? "livre" : "turma");
  const [turmaId, setTurmaId] = useState(atribuicao?.classroomId ?? "");
  const [livre, setLivre] = useState(atribuicao?.freeResponsible ?? "");
  const [erros, setErros] = useState<Erros>({});
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const turmasOrdenadas = turmas
    .slice()
    .sort((esquerda, direita) => (esquerda.minAge ?? 99) - (direita.minAge ?? 99) || esquerda.name.localeCompare(direita.name, "pt-BR"));

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    dialogo.current?.querySelector<HTMLElement>("button, input")?.focus();
    const aoEscapar = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === "Escape" && !envio.current) fechar.current();
    };
    document.addEventListener("keydown", aoEscapar);
    return () => {
      document.removeEventListener("keydown", aoEscapar);
      anterior?.focus();
    };
  }, []);

  function escolherModo(proximo: string) {
    const valor = proximo === "livre" ? "livre" : "turma";
    setModo(valor);
    if (valor === "turma") setLivre("");
    else setTurmaId("");
    setErros((atual) => ({ ...atual, classroomId: "", freeResponsible: "", modo: "" }));
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (envio.current) return;
    const corpo = {
      date: data,
      kind,
      prayerMoment: oracao ? momento || null : null,
      classroomId: !oracao || modo === "turma" ? turmaId || null : null,
      freeResponsible: oracao && modo === "livre" ? livre : null,
    };
    const analisado = presentationAssignmentSchema.safeParse(corpo);
    if (!analisado.success) {
      const proximos: Erros = {};
      for (const issue of analisado.error.issues) {
        const campo = issue.path[0];
        if (typeof campo === "string" && !proximos[campo as keyof Erros]) proximos[campo as keyof Erros] = issue.message;
      }
      setErros(proximos);
      setErro(analisado.error.issues[0]?.message ?? "Confira os dados da atribuição.");
      return;
    }
    envio.current = true;
    setEnviando(true);
    setErro("");
    try {
      await aoSalvar(analisado.data);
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

  const opcoesDia = dias.map((item) => ({ valor: item, rotulo: rotuloDiaColonia(item)?.completo ?? item }));
  const opcoesMomento = prayerMoments.map((item) => ({ valor: item, rotulo: prayerMomentLabels[item] }));
  const opcoesTurma = turmasOrdenadas.map((turma) => ({ valor: turma.id, rotulo: turma.name }));
  const usaTurma = !oracao || modo === "turma";

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#162b4666] p-3 sm:items-center" onMouseDown={aoFechar}>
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
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={salvar} noValidate>
          <header className="border-b border-[#d7e6f5] bg-[linear-gradient(120deg,#eef6fd,#ffffff_72%)] px-5 py-5 sm:px-6">
            <p className="text-[11px] font-bold tracking-[0.16em] text-brand">{presentationKindLabels[kind].toUpperCase()}</p>
            <h2 id={tituloId} className="mt-1 text-xl font-bold tracking-[-0.4px] text-[#243b56] sm:text-2xl">
              {editando ? "Editar atribuição" : "Adicionar atribuição"}
            </h2>
            <p id={descricaoId} className="mt-1 text-sm leading-relaxed text-[#5d738c]">
              {oracao
                ? "Escolha o dia, o momento e uma turma ou o nome de quem não está nas turmas."
                : "Escolha o dia e a turma responsável, incluindo Estágio."}
            </p>
          </header>
          <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
            <Campo rotulo="Dia" erro={erros.date}>
              <Seletor valor={data} aoMudar={setData} opcoes={opcoesDia} obrigatorio rotuloAcessivel="Dia da atribuição" />
            </Campo>
            {oracao ? (
              <Campo rotulo="Momento" erro={erros.prayerMoment}>
                <Seletor
                  valor={momento}
                  aoMudar={setMomento}
                  opcoes={opcoesMomento}
                  obrigatorio
                  placeholder="Selecione o momento…"
                  rotuloAcessivel="Momento da oração"
                />
              </Campo>
            ) : null}
            {oracao ? (
              <Campo rotulo="Quem conduz" erro={erros.modo}>
                <Seletor
                  valor={modo}
                  aoMudar={escolherModo}
                  opcoes={[
                    { valor: "turma", rotulo: "Turma da edição" },
                    { valor: "livre", rotulo: "Outra pessoa" },
                  ]}
                  rotuloAcessivel="Origem do responsável"
                />
              </Campo>
            ) : null}
            {usaTurma ? (
              <Campo rotulo="Turma" erro={erros.classroomId} descricao="A lista inclui todas as turmas da edição, com o Estágio.">
                <Seletor
                  valor={turmaId}
                  aoMudar={setTurmaId}
                  opcoes={opcoesTurma}
                  obrigatorio
                  placeholder={opcoesTurma.length ? "Selecione a turma…" : "Nenhuma turma cadastrada"}
                  desabilitado={opcoesTurma.length === 0}
                  rotuloAcessivel="Turma responsável"
                />
              </Campo>
            ) : (
              <Campo rotulo="Nome do responsável" erro={erros.freeResponsible} descricao="Para quem não pertence a nenhuma turma.">
                <Entrada
                  value={livre}
                  maxLength={160}
                  autoComplete="name"
                  onChange={(evento) => setLivre(evento.target.value)}
                  placeholder="Nome da pessoa"
                />
              </Campo>
            )}
            {erro ? <Alerta>{erro}</Alerta> : null}
          </div>
          <footer className="flex w-full flex-col-reverse gap-2 border-t border-[#e8eef5] bg-white px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={aoFechar} disabled={enviando}>
              Cancelar
            </Button>
            <Button type="submit" className="w-full sm:w-auto" loading={enviando}>
              {editando ? "Salvar alterações" : "Salvar atribuição"}
            </Button>
          </footer>
        </form>
      </div>
    </div>
  );
}
