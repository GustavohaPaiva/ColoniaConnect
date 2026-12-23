import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { EDITION_DEFAULT_NAME, editionCreateSchema } from "@colonia/shared";
import { Alerta } from "@/components/ui/Alerta";
import { Campo } from "@/components/ui/Campo";
import { Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { Button } from "@/components/ui/button";
import { mensagemDeErro } from "@/lib/erros";
import { anosSelecionaveis } from "../edicoes.apresentacao";
import { criarEdicao } from "../edicoes.api";

export function ModalNovaEdicao({
  aoFechar,
  aoConcluir,
}: {
  aoFechar: () => void;
  aoConcluir: (id: string) => void;
}) {
  const tituloId = useId();
  const descricaoId = useId();
  const dialogo = useRef<HTMLDivElement>(null);
  const envio = useRef(false);
  const opcoesAno = anosSelecionaveis().map((valor) => ({
    valor: String(valor),
    rotulo: String(valor),
  }));
  const [nome, setNome] = useState(EDITION_DEFAULT_NAME);
  const [ano, setAno] = useState(opcoesAno[0]?.valor ?? "");
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    dialogo.current?.querySelector<HTMLElement>("input")?.focus();
    return () => anterior?.focus();
  }, []);

  function aoTeclar(evento: KeyboardEvent<HTMLDivElement>) {
    if (evento.key === "Escape") {
      evento.preventDefault();
      if (!enviando) aoFechar();
      return;
    }
    if (evento.key !== "Tab" || !dialogo.current) return;
    const focaveis = [
      ...dialogo.current.querySelectorAll<HTMLElement>(
        "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])",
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

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (envio.current) return;
    setErro("");
    setErros({});
    const analisado = editionCreateSchema.safeParse({
      year: Number(ano),
      name: nome,
    });
    if (!analisado.success) {
      const mapa: Record<string, string> = {};
      for (const issue of analisado.error.issues) {
        const chave = String(issue.path[0] ?? "form");
        if (!mapa[chave]) mapa[chave] = issue.message;
      }
      setErros(mapa);
      return;
    }
    envio.current = true;
    setEnviando(true);
    try {
      const criada = await criarEdicao(analisado.data);
      aoConcluir(criada.id);
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      envio.current = false;
      setEnviando(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[#162b4666] p-3 sm:items-center"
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
        className="flex max-h-[min(92dvh,36rem)] w-full max-w-lg flex-col overflow-hidden rounded-[28px] border border-[#d5e6f6] bg-[#f4f8fc] text-foreground shadow-[0_24px_60px_#18324b33]"
        onMouseDown={(evento) => evento.stopPropagation()}
        onKeyDown={aoTeclar}
      >
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={salvar}
          noValidate
        >
          <header className="relative overflow-hidden border-b border-[#d7e6f5] bg-[linear-gradient(120deg,#eef6fd,#ffffff_72%)] px-5 py-5 sm:px-6">
            <p className="text-[11px] font-bold tracking-[0.16em] text-brand">
              NOVA EDIÇÃO
            </p>
            <h2
              id={tituloId}
              className="mt-1 text-xl font-bold tracking-[-0.4px] text-[#243b56] sm:text-2xl"
            >
              Criar edição
            </h2>
            <p
              id={descricaoId}
              className="mt-1 max-w-xl text-sm leading-relaxed text-[#5d738c]"
            >
              Informe o nome e o ano. A edição nasce em preparação, sem copiar
              crianças, matrículas ou voluntários de outras edições.
            </p>
          </header>
          <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
            <Campo rotulo="Nome" erro={erros.name}>
              <Entrada
                value={nome}
                maxLength={120}
                required
                onChange={(evento) => setNome(evento.target.value)}
              />
            </Campo>
            <Campo rotulo="Ano" erro={erros.year}>
              <Seletor
                valor={ano}
                aoMudar={setAno}
                opcoes={opcoesAno}
                obrigatorio
                rotuloAcessivel="Ano da edição"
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
              Criar edição
            </Button>
          </footer>
        </form>
      </div>
    </div>
  );
}
