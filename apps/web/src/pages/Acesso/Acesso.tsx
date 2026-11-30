import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Eye, EyeOff, Lock, Tent, User, Shield, Database } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Entrada } from "@/components/ui/Entrada";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { Carregando } from "@/components/ui/Carregando";
import { cn } from "@/lib/utils";

export type ModoAcesso = "login" | "obrigatoria" | "voluntaria";

const TRUST_ITEMS = [
  { label: "Ambiente seguro", icon: Shield },
  { label: "Acesso aos dados", icon: Database },
  { label: "Dados protegidos", icon: Lock },
];

type PropriedadesAcesso = {
  modo: ModoAcesso;
  nomeUsuario: string;
  senha: string;
  senhaAtual: string;
  novaSenha: string;
  erro: string;
  aviso: string;
  ocupado: boolean;
  aoMudarNomeUsuario: (valor: string) => void;
  aoMudarSenha: (valor: string) => void;
  aoMudarSenhaAtual: (valor: string) => void;
  aoMudarNovaSenha: (valor: string) => void;
  aoEntrar: (evento: FormEvent) => void;
  aoTrocarSenha: (evento: FormEvent) => void;
  aoVoltar: () => void;
};

const anoAtual = new Date().getFullYear();

const MARCA_FRASE = "Cuidar, organizar e conectar.";
const MARCA_TEXTO =
  "Um espaço para a equipe organizar o dia, colaborar com clareza e cuidar de cada criança durante a Colônia de Férias.";
const VERSICULO_REF = "Mt 19,14";
const VERSICULO =
  "Disse-lhes Jesus: Deixai vir a mim estas criancinhas e não as impeçais, porque delas é o Reino dos Céus.";

const conteudo: Record<
  ModoAcesso,
  { titulo: string; descricao?: string; acao: string }
> = {
  login: {
    titulo: "Acesse sua conta",
    acao: "Entrar",
  },
  obrigatoria: {
    titulo: "Defina sua nova senha",
    descricao:
      "Sua senha atual é temporária. Defina uma nova para continuar. A troca encerra as sessões desta conta e, até lá, as outras funções ficam bloqueadas.",
    acao: "Salvar nova senha",
  },
  voluntaria: {
    titulo: "Trocar senha",
    descricao:
      "A sessão dura 8 horas. Ao trocar a senha, todas as sessões desta conta são encerradas.",
    acao: "Salvar nova senha",
  },
};

const classeRotulo =
  "[&_label]:text-sm! [&_label]:font-semibold! [&_label]:text-[#344b65]!";

function Marca({
  sobreEscuro = false,
  compacta = false,
}: {
  sobreEscuro?: boolean;
  compacta?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-center",
        compacta ? "gap-2.5" : "gap-3",
      )}
    >
      <span
        className={cn(
          "grid shrink-0 place-items-center rounded-2xl bg-[linear-gradient(145deg,#55a7e9,#246bb3)] text-white shadow-[0_1px_2px_#18324b14,0_3px_8px_#287bcd22]",
          compacta ? "size-10" : "size-12",
          sobreEscuro && "ring-1 ring-white/35",
        )}
        aria-hidden
      >
        <Tent size={compacta ? 18 : 22} />
      </span>
      <span className="min-w-0">
        <span
          className={cn(
            "block truncate font-[750] leading-[1.05] tracking-[-0.45px]",
            compacta ? "text-[15px]" : "text-xl",
            sobreEscuro ? "text-white" : "text-[#24364c]",
          )}
        >
          Colônia
          <span className={sobreEscuro ? "text-[#d6e9fa]" : "text-brand"}>
            Connect
          </span>
        </span>
        <small
          className={cn(
            "mt-0.5 block truncate text-[8px] leading-[1.2] font-bold tracking-[1.15px]",
            sobreEscuro ? "text-white/75" : "text-[#7c8ca1]",
          )}
        >
          GESTÃO DA COLÔNIA
        </small>
      </span>
    </div>
  );
}

function Grade({ id }: { id: string }) {
  return (
    <svg className="h-full w-full" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id={id} width="36" height="36" patternUnits="userSpaceOnUse">
          <path d="M36 0H0V36" fill="none" stroke="white" strokeWidth="0.45" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

function PainelIdentidade() {
  return (
    <aside className="relative hidden overflow-hidden lg:sticky lg:top-0 lg:flex lg:h-svh lg:w-[45%] lg:shrink-0 lg:flex-col">
      <div
        className="absolute inset-0 bg-[linear-gradient(145deg,#1c5490_0%,#287bcd_52%,#1c5490_100%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -left-24 top-10 size-80 rounded-full bg-[#d6e9fa]/25 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-16 bottom-0 size-96 rounded-full bg-[#eaf3fc]/15 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.16]"
        aria-hidden
      >
        <Grade id="acesso-grade" />
      </div>
      <div className="relative z-10 flex h-full flex-col justify-between px-10 py-12 xl:px-14">
        <div className="motion-safe:animate-acesso-entrar">
          <Marca sobreEscuro />
        </div>
        <div className="motion-safe:animate-acesso-entrar motion-safe:[animation-delay:80ms]">
          <p className="max-w-md text-[1.85rem] leading-[1.2] font-semibold tracking-tight text-white xl:text-4xl">
            {MARCA_FRASE}
          </p>
          <p className="mt-4 max-w-md text-base leading-relaxed text-white/90">
            {MARCA_TEXTO}
          </p>
          <span
            className="mb-4 mt-4 block h-0.5 w-10 rounded-full bg-[#d6e9fa]"
            aria-hidden
          />
          <p className="mt-4 max-w-md text-base leading-relaxed text-white/90">
            "{VERSICULO}" {VERSICULO_REF}
          </p>
        </div>
        <p className="text-xs text-white/80">
          © {anoAtual} Colônia de Férias. Todos os direitos reservados.
        </p>
      </div>
    </aside>
  );
}

function FaixaMobile({ titulo }: { titulo: string }) {
  return (
    <header className="relative shrink-0 overflow-hidden lg:hidden">
      <div
        className="absolute inset-0 bg-[linear-gradient(145deg,#1c5490_0%,#287bcd_58%,#1c5490_100%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -left-16 -top-8 size-56 rounded-full bg-[#d6e9fa]/35 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-12 top-12 size-44 rounded-full bg-[#eaf3fc]/25 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        aria-hidden
      >
        <Grade id="acesso-grade-mobile" />
      </div>
      <div className="relative px-6 pt-[max(2.5rem,env(safe-area-inset-top))] pb-16 sm:px-10 sm:pt-12">
        <div className="mx-auto flex max-w-lg flex-col items-center text-center motion-safe:animate-acesso-entrar">
          <Marca sobreEscuro />
          <p className="mt-6 text-xl leading-tight font-semibold tracking-tight text-white sm:text-2xl">
            {MARCA_FRASE}
          </p>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/90">
            {MARCA_TEXTO}
          </p>
          <div className="mt-6">
            <p className="text-lg font-bold tracking-wide text-white sm:text-xl">
              {VERSICULO_REF}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[#d6e9fa] sm:text-base">
              "{VERSICULO}"
            </p>
          </div>
          <div className="mt-8">
            <span
              className="mb-3 inline-block h-0.5 w-10 rounded-full bg-[#d6e9fa]"
              aria-hidden
            />
            <p className="text-lg font-semibold tracking-wide text-white">
              {titulo}
            </p>
          </div>
        </div>
      </div>
      <svg
        className="absolute bottom-0 left-0 block aspect-[1440/72] w-full text-white"
        viewBox="0 0 1440 72"
        preserveAspectRatio="none"
        aria-hidden
      >
        <path
          fill="currentColor"
          d="M0,36 C240,72 480,8 720,36 C960,64 1200,16 1440,32 L1440,72 L0,72 Z"
        />
      </svg>
    </header>
  );
}

function CampoComIcone({
  rotulo,
  icone,
  acao,
  children,
}: {
  rotulo: string;
  icone: ReactNode;
  acao?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="relative">
      <Campo rotulo={rotulo} className={classeRotulo}>
        {children}
      </Campo>
      <span
        className="pointer-events-none absolute bottom-3.5 left-3.5 grid size-4 place-items-center text-[#94a3b8]"
        aria-hidden
      >
        {icone}
      </span>
      {acao}
    </div>
  );
}

function CampoSenha({
  rotulo,
  valor,
  placeholder,
  autoComplete,
  desabilitado,
  visivel,
  aoAlternar,
  aoMudar,
}: {
  rotulo: string;
  valor: string;
  placeholder: string;
  autoComplete: string;
  desabilitado: boolean;
  visivel: boolean;
  aoAlternar: () => void;
  aoMudar: (valor: string) => void;
}) {
  const id = useId();
  return (
    <CampoComIcone
      rotulo={rotulo}
      icone={<Lock className="size-4" />}
      acao={
        <button
          type="button"
          className="absolute right-0 bottom-0 grid size-11 place-items-center rounded-xl text-[#667a93] hover:text-brand-dark focus-visible:text-brand-dark disabled:cursor-not-allowed disabled:opacity-60"
          aria-controls={id}
          aria-pressed={visivel}
          aria-label={
            visivel
              ? `Ocultar ${rotulo.toLocaleLowerCase("pt-BR")}`
              : `Mostrar ${rotulo.toLocaleLowerCase("pt-BR")}`
          }
          disabled={desabilitado}
          onClick={aoAlternar}
        >
          {visivel ? (
            <EyeOff className="size-[18px]" aria-hidden />
          ) : (
            <Eye className="size-[18px]" aria-hidden />
          )}
        </button>
      }
    >
      <Entrada
        id={id}
        type={visivel ? "text" : "password"}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={valor}
        disabled={desabilitado}
        className="pr-12 pl-11 text-base"
        onChange={(evento) => aoMudar(evento.target.value)}
      />
    </CampoComIcone>
  );
}

export function Acesso({
  modo,
  nomeUsuario,
  senha,
  senhaAtual,
  novaSenha,
  erro,
  aviso,
  ocupado,
  aoMudarNomeUsuario,
  aoMudarSenha,
  aoMudarSenhaAtual,
  aoMudarNovaSenha,
  aoEntrar,
  aoTrocarSenha,
  aoVoltar,
}: PropriedadesAcesso) {
  const [visivel, setVisivel] = useState({
    acesso: false,
    atual: false,
    nova: false,
  });
  const texto = conteudo[modo];
  const trocando = modo !== "login";
  function alternar(campo: keyof typeof visivel) {
    setVisivel((atual) => ({ ...atual, [campo]: !atual[campo] }));
  }

  return (
    <main className="flex min-h-svh flex-col overflow-x-clip bg-[#f7f9fc] lg:flex-row">
      <PainelIdentidade />
      <div className="relative flex min-w-0 flex-1 flex-col bg-white lg:bg-transparent">
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          aria-hidden
        >
          <div className="absolute -top-16 -left-16 size-56 rounded-full bg-[#d6e9fa]/70 blur-3xl" />
          <div className="absolute right-0 bottom-0 size-64 rounded-full bg-[#eaf3fc] blur-3xl" />
        </div>
        <FaixaMobile titulo={texto.titulo} />
        <div className="relative z-10 flex flex-1 flex-col px-[max(1.25rem,env(safe-area-inset-left))] pt-3 pr-[max(1.25rem,env(safe-area-inset-right))] pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-8 sm:pt-5 lg:justify-center lg:px-[8%] lg:py-10">
          <section className="mx-auto w-full max-w-[28rem] motion-safe:animate-acesso-entrar">
            <div className="relative">
              <div
                className="absolute -inset-px rounded-3xl bg-gradient-to-br from-brand/45 via-[#d6e9fa] to-brand-dark/30 lg:hidden"
                aria-hidden
              />
            <div className="relative overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_50px_-15px_#18324b26] lg:border-[#e3eaf2] lg:shadow-[0_18px_44px_-24px_#1c549047]">
              <div
                className="h-1.5 bg-gradient-to-r from-brand to-brand-dark"
                aria-hidden
              />
              <div className="p-6 sm:p-8">
                <div className="flex items-center gap-3.5 border-b border-[#e8eef5] pb-5 lg:mb-5 lg:gap-3 lg:border-b-0 lg:pb-0">
                  <span
                    className="grid size-10 shrink-0 place-items-center rounded-2xl bg-secondary text-brand ring-1 ring-[#d6e9fa] lg:ring-0"
                    aria-hidden
                  >
                    {trocando ? (
                      <Lock className="size-[18px]" />
                    ) : (
                      <User className="size-[18px]" />
                    )}
                  </span>
                  <h1 className="text-[0.9375rem] leading-snug font-semibold text-[#24364c] lg:text-2xl lg:leading-tight lg:font-bold lg:tracking-tight lg:text-brand-dark">
                    {texto.titulo}
                  </h1>
                </div>
                {texto.descricao ? (
                  <p className="mt-4 text-sm leading-relaxed text-muted-foreground lg:mt-0">
                    {texto.descricao}
                  </p>
                ) : null}
                {erro ? (
                  <div className="mt-4">
                    <Alerta>{erro}</Alerta>
                  </div>
                ) : null}
                {aviso ? (
                  <div className="mt-4">
                    <Aviso className="text-brand-dark">{aviso}</Aviso>
                  </div>
                ) : null}
                <form
                  className="mt-5 grid gap-4"
                  onSubmit={trocando ? aoTrocarSenha : aoEntrar}
                >
                  {modo === "login" ? (
                    <CampoComIcone
                      rotulo="Usuário"
                      icone={<User className="size-4" />}
                    >
                      <Entrada
                        name="username"
                        autoComplete="username"
                        placeholder="ex.: maria.silva"
                        value={nomeUsuario}
                        disabled={ocupado}
                        className="pl-11 text-base"
                        onChange={(evento) =>
                          aoMudarNomeUsuario(evento.target.value)
                        }
                      />
                    </CampoComIcone>
                  ) : null}
                  {modo === "login" ? (
                    <CampoSenha
                      rotulo="Senha"
                      valor={senha}
                      placeholder="Sua senha"
                      autoComplete="current-password"
                      desabilitado={ocupado}
                      visivel={visivel.acesso}
                      aoAlternar={() => alternar("acesso")}
                      aoMudar={aoMudarSenha}
                    />
                  ) : (
                    <>
                      <CampoSenha
                        rotulo="Senha atual"
                        valor={senhaAtual}
                        placeholder="Senha atual"
                        autoComplete="current-password"
                        desabilitado={ocupado}
                        visivel={visivel.atual}
                        aoAlternar={() => alternar("atual")}
                        aoMudar={aoMudarSenhaAtual}
                      />
                      <CampoSenha
                        rotulo="Nova senha"
                        valor={novaSenha}
                        placeholder="No mínimo 15 caracteres"
                        autoComplete="new-password"
                        desabilitado={ocupado}
                        visivel={visivel.nova}
                        aoAlternar={() => alternar("nova")}
                        aoMudar={aoMudarNovaSenha}
                      />
                    </>
                  )}
                  <Button className="w-full" type="submit" loading={ocupado}>
                    {ocupado ? "Aguarde…" : texto.acao}
                  </Button>
                </form>
                {modo === "voluntaria" ? (
                  <Button
                    className="mt-3 w-full"
                    variant="outline"
                    onClick={aoVoltar}
                  >
                    Voltar
                  </Button>
                ) : null}
                {modo === "login" ? (
                  <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">
                    Esqueceu a senha?{" "}
                    <span className="text-brand-dark font-bold">
                      Entre em contato com a coordenação geral.
                    </span>
                  </p>
                ) : null}
              </div>
            </div>
            </div>
            <div className="mt-6 text-center lg:text-left">
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 lg:justify-start">
                {TRUST_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <span
                      key={item.label}
                      className="inline-flex items-center gap-1.5 text-[0.7rem] font-medium text-muted-foreground"
                    >
                      <Icon className="size-3.5 text-brand-dark font-bold" />
                      {item.label}
                    </span>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

export function AcessoCarregando() {
  return (
    <main className="grid min-h-svh place-items-center bg-[#f7f9fc] px-4">
      <div className="flex flex-col items-center gap-5">
        <span className="motion-safe:animate-acesso-entrar">
          <Marca />
        </span>
        <span
          className="size-6 animate-spin rounded-full border-2 border-[#d6e9fa] border-t-brand motion-reduce:animate-none"
          aria-hidden
        />
        <Carregando rotulo="Carregando…" />
      </div>
    </main>
  );
}
