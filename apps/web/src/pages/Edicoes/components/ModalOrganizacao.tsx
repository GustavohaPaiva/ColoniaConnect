import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  classroomInputSchema,
  rotuloFaixaIdade,
  teamInputSchema,
} from "@colonia/shared";
import { Alerta } from "@/components/ui/Alerta";
import { Campo } from "@/components/ui/Campo";
import { Entrada } from "@/components/ui/Entrada";
import { Button } from "@/components/ui/button";
import { mensagemDeErro } from "@/lib/erros";
import { cn } from "@/lib/utils";
import type {
  CorpoTurma,
  EquipeOrganizacao,
  TurmaOrganizacao,
} from "../organizacao.types";

function usarDialogo(aoFechar: () => void, enviando: boolean) {
  const dialogo = useRef<HTMLDivElement>(null);
  const fechar = useRef(aoFechar);
  const ocupado = useRef(enviando);
  fechar.current = aoFechar;
  ocupado.current = enviando;
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    dialogo.current?.querySelector<HTMLElement>("input, button")?.focus();
    const aoEscapar = (evento: globalThis.KeyboardEvent) => {
      if (evento.key !== "Escape" || ocupado.current) return;
      if (document.querySelector("[role='listbox']")) return;
      fechar.current();
    };
    document.addEventListener("keydown", aoEscapar);
    return () => {
      document.removeEventListener("keydown", aoEscapar);
      anterior?.focus();
    };
  }, []);
  return dialogo;
}

function aoTeclar(
  evento: KeyboardEvent<HTMLDivElement>,
  enviando: boolean,
  aoFechar: () => void,
) {
  if (evento.key === "Escape") {
    if (document.querySelector("[role='listbox']")) return;
    evento.preventDefault();
    if (!enviando) aoFechar();
    return;
  }
  if (evento.key !== "Tab") return;
  const dialogo = evento.currentTarget;
  const focaveis = [
    ...dialogo.querySelectorAll<HTMLElement>(
      "button, input, textarea, select, [href], [tabindex]:not([tabindex='-1'])",
    ),
  ].filter((item) => !item.hasAttribute("disabled") && item.tabIndex !== -1);
  if (!focaveis.length) return;
  const primeiro = focaveis[0]!;
  const ultimo = focaveis[focaveis.length - 1]!;
  if (evento.shiftKey && document.activeElement === primeiro) {
    evento.preventDefault();
    ultimo.focus();
  } else if (!evento.shiftKey && document.activeElement === ultimo) {
    evento.preventDefault();
    primeiro.focus();
  }
}

export function DialogoEdicao({
  titulo,
  descricao,
  identificacao,
  aoFechar,
  enviando,
  ampla = false,
  painelAmplo = false,
  children,
}: {
  titulo: string;
  descricao: string;
  identificacao: string;
  aoFechar: () => void;
  enviando: boolean;
  ampla?: boolean;
  painelAmplo?: boolean;
  children: ReactNode;
}) {
  const tituloId = useId();
  const descricaoId = useId();
  const dialogo = usarDialogo(aoFechar, enviando);
  return (
    <div
      className={cn(
        "fixed inset-0 z-[70] flex items-end justify-center bg-[#162b4666] sm:items-center",
        painelAmplo ? "p-0 sm:p-3" : "p-3",
      )}
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget && !enviando) aoFechar();
      }}
    >
      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        aria-describedby={descricaoId}
        className={cn(
          "flex w-full flex-col overflow-hidden border border-[#d5e6f6] bg-[#f4f8fc] text-foreground shadow-[0_24px_60px_#18324b33]",
          painelAmplo
            ? "h-dvh max-h-dvh rounded-none sm:h-auto sm:max-h-[min(92dvh,52rem)] sm:max-w-4xl sm:rounded-[28px]"
            : cn(
                "rounded-[28px]",
                ampla
                  ? "max-h-[min(92dvh,48rem)] max-w-2xl"
                  : "max-h-[min(92dvh,40rem)] max-w-lg",
              ),
        )}
        onMouseDown={(evento) => evento.stopPropagation()}
        onKeyDown={(evento) => aoTeclar(evento, enviando, aoFechar)}
      >
        <header className="relative shrink-0 overflow-hidden border-b border-[#d7e6f5] bg-[linear-gradient(120deg,#eef6fd,#ffffff_72%)] px-5 py-5 sm:px-6">
          <p className="text-[11px] font-bold tracking-[0.16em] text-brand">
            {identificacao}
          </p>
          <h2
            id={tituloId}
            className="mt-1 text-xl font-bold tracking-[-0.4px] text-[#243b56] sm:text-2xl"
          >
            {titulo}
          </h2>
          <p
            id={descricaoId}
            className="mt-1 max-w-xl text-sm leading-relaxed text-[#5d738c]"
          >
            {descricao}
          </p>
        </header>
        {children}
      </div>
    </div>
  );
}

function numero(valor: string) {
  const texto = valor.trim();
  if (!/^\d+$/.test(texto)) return Number.NaN;
  return Number(texto);
}

export function ModalTurma({
  turma,
  aoFechar,
  aoSalvar,
}: {
  turma: TurmaOrganizacao | null;
  aoFechar: () => void;
  aoSalvar: (corpo: CorpoTurma) => Promise<void>;
}) {
  const [nome, setNome] = useState(turma?.name ?? "");
  const [minima, setMinima] = useState(
    turma?.minAge == null ? "" : String(turma.minAge),
  );
  const [maxima, setMaxima] = useState(
    turma?.maxAge == null ? "" : String(turma.maxAge),
  );
  const [capacidade, setCapacidade] = useState(
    turma ? String(turma.capacity) : "20",
  );
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const envio = useRef(false);
  const edicao = Boolean(turma);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (envio.current) return;
    setErro("");
    const analisado = classroomInputSchema.safeParse({
      name: nome,
      minAge: numero(minima),
      maxAge: numero(maxima),
      capacity: numero(capacidade),
    });
    if (!analisado.success) {
      const mapa: Record<string, string> = {};
      for (const issue of analisado.error.issues) {
        const chave = String(issue.path[0] ?? "form");
        if (!mapa[chave]) mapa[chave] = issue.message;
      }
      if (!minima.trim()) mapa.minAge = "Informe a idade mínima.";
      if (!maxima.trim()) mapa.maxAge = "Informe a idade máxima.";
      if (!capacidade.trim()) mapa.capacity = "Informe a capacidade.";
      setErros(mapa);
      return;
    }
    setErros({});
    envio.current = true;
    setEnviando(true);
    try {
      await aoSalvar(analisado.data);
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      envio.current = false;
      setEnviando(false);
    }
  }

  const faixa =
    Number.isInteger(numero(minima)) &&
    Number.isInteger(numero(maxima)) &&
    numero(minima) <= numero(maxima)
      ? rotuloFaixaIdade(numero(minima), numero(maxima))
      : null;

  return (
    <DialogoEdicao
      identificacao={edicao ? "EDITAR TURMA" : "NOVA TURMA"}
      titulo={edicao ? turma!.name : "Cadastrar turma"}
      descricao="Informe o nome, a faixa etária e a capacidade. Idades iguais formam uma turma de um ano só."
      aoFechar={aoFechar}
      enviando={enviando}
    >
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={salvar}
        noValidate
      >
        <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          <Campo rotulo="Nome da turma" erro={erros.name}>
            <Entrada
              value={nome}
              maxLength={80}
              required
              autoComplete="off"
              onChange={(evento) => setNome(evento.target.value)}
            />
          </Campo>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Idade mínima" erro={erros.minAge}>
              <Entrada
                inputMode="numeric"
                value={minima}
                required
                autoComplete="off"
                onChange={(evento) => setMinima(evento.target.value)}
              />
            </Campo>
            <Campo rotulo="Idade máxima" erro={erros.maxAge}>
              <Entrada
                inputMode="numeric"
                value={maxima}
                required
                autoComplete="off"
                onChange={(evento) => setMaxima(evento.target.value)}
              />
            </Campo>
          </div>
          <Campo
            rotulo="Capacidade máxima de crianças"
            descricao={
              faixa
                ? `Faixa etária: ${faixa}.`
                : "A capacidade não pode ficar abaixo das vagas já ocupadas."
            }
            erro={erros.capacity}
          >
            <Entrada
              inputMode="numeric"
              value={capacidade}
              required
              autoComplete="off"
              onChange={(evento) => setCapacidade(evento.target.value)}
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
            {edicao ? "Salvar turma" : "Cadastrar turma"}
          </Button>
        </footer>
      </form>
    </DialogoEdicao>
  );
}

export function ModalEquipe({
  equipe,
  aoFechar,
  aoSalvar,
}: {
  equipe: EquipeOrganizacao | null;
  aoFechar: () => void;
  aoSalvar: (nome: string) => Promise<void>;
}) {
  const [nome, setNome] = useState(equipe?.name ?? "");
  const [erroCampo, setErroCampo] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const envio = useRef(false);
  const edicao = Boolean(equipe);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (envio.current) return;
    setErro("");
    const analisado = teamInputSchema.safeParse({ name: nome });
    if (!analisado.success) {
      setErroCampo(
        analisado.error.issues[0]?.message ?? "Informe o nome da equipe.",
      );
      return;
    }
    setErroCampo("");
    envio.current = true;
    setEnviando(true);
    try {
      await aoSalvar(analisado.data.name);
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      envio.current = false;
      setEnviando(false);
    }
  }

  return (
    <DialogoEdicao
      identificacao={edicao ? "EDITAR EQUIPE" : "NOVA EQUIPE"}
      titulo={edicao ? equipe!.name : "Cadastrar equipe"}
      descricao="Informe o nome da equipe. Qualquer nome operacional pode ser cadastrado."
      aoFechar={aoFechar}
      enviando={enviando}
    >
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={salvar}
        noValidate
      >
        <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          <Campo rotulo="Nome da equipe" erro={erroCampo}>
            <Entrada
              value={nome}
              maxLength={80}
              required
              autoComplete="off"
              onChange={(evento) => setNome(evento.target.value)}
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
            {edicao ? "Salvar equipe" : "Cadastrar equipe"}
          </Button>
        </footer>
      </form>
    </DialogoEdicao>
  );
}

export function ModalConfirmar({
  titulo,
  descricao,
  confirmar,
  perigo,
  aoFechar,
  aoConfirmar,
}: {
  titulo: string;
  descricao: string;
  confirmar: string;
  perigo?: boolean;
  aoFechar: () => void;
  aoConfirmar: () => Promise<void>;
}) {
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const envio = useRef(false);

  async function executar() {
    if (envio.current) return;
    envio.current = true;
    setEnviando(true);
    setErro("");
    try {
      await aoConfirmar();
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      envio.current = false;
      setEnviando(false);
    }
  }

  return (
    <DialogoEdicao
      identificacao="CONFIRMAR"
      titulo={titulo}
      descricao={descricao}
      aoFechar={aoFechar}
      enviando={enviando}
    >
      <div className="grid gap-4 px-5 py-4">
        {erro ? <Alerta>{erro}</Alerta> : null}
        <footer className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={aoFechar}
            disabled={enviando}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant={perigo ? "danger" : "default"}
            className="w-full"
            loading={enviando}
            onClick={executar}
          >
            {confirmar}
          </Button>
        </footer>
      </div>
    </DialogoEdicao>
  );
}
