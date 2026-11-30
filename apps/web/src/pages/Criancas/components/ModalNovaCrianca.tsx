import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { HeartPulse, MapPin, Phone, UserRound } from "lucide-react";
import {
  ageOn,
  bandForAge,
  childInputSchema,
  enrollmentAgeMessage,
  medicationSchema,
  restrictionInputSchema,
} from "@colonia/shared";
import type { ViewerEdition } from "@colonia/shared";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/Campo";
import { Entrada, AreaTexto } from "@/components/ui/Entrada";
import { SeletorData } from "@/components/ui/SeletorData";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { formatarDataBrasileira } from "@/lib/datas";
import { mensagemDeErro } from "@/lib/erros";
import {
  conferirDuplicidade,
  inscreverCrianca,
  salvarCuidados,
} from "../criancas.api";
import type { CorrespondenciaCrianca } from "../criancas.types";
import { EscolhaSimNao } from "./EscolhaSimNao";

type Resposta = "" | "sim" | "nao";
type Medicamento = {
  name: string;
  dose: string;
  period: string;
  schedule: string;
  instructions: string;
};
type Formulario = {
  fullName: string;
  birthDate: string;
  street: string;
  neighborhood: string;
  number: string;
  guardianName: string;
  relationship: string;
  phone: string;
  secondaryPhone: string;
  alergia: Resposta;
  alergias: string;
  observacaoAlergia: string;
  neuro: Resposta;
  condicao: string;
  observacaoNeuro: string;
  medicamento: Resposta;
  medicamentos: Medicamento[];
};

const vazio: Formulario = {
  fullName: "",
  birthDate: "",
  street: "",
  neighborhood: "",
  number: "",
  guardianName: "",
  relationship: "",
  phone: "",
  secondaryPhone: "",
  alergia: "",
  alergias: "",
  observacaoAlergia: "",
  neuro: "",
  condicao: "",
  observacaoNeuro: "",
  medicamento: "",
  medicamentos: [],
};
const medicamentoVazio = (): Medicamento => ({
  name: "",
  dose: "",
  period: "",
  schedule: "",
  instructions: "",
});

function mascaraTelefone(valor: string) {
  const digitos = valor.replace(/\D/g, "").slice(0, 11);
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 6)
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
  if (digitos.length <= 10)
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
}

function previsao(nascimento: string, referencia: string) {
  if (!nascimento) return null;
  try {
    const idade = ageOn(nascimento, referencia);
    return {
      idade,
      bloqueio: enrollmentAgeMessage(idade),
      faixa: bandForAge(idade),
    };
  } catch {
    return null;
  }
}

function Secao({
  icone,
  titulo,
  texto,
  children,
}: {
  icone: ReactNode;
  titulo: string;
  texto?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[22px] border border-[#d7e6f4] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#eaf3fc] text-brand">
          {icone}
        </span>
        <div>
          <h3 className="text-base font-bold tracking-[-0.2px] text-[#243b56]">
            {titulo}
          </h3>
          {texto ? (
            <p className="mt-0.5 text-sm leading-relaxed text-[#6d8298]">
              {texto}
            </p>
          ) : null}
        </div>
      </div>
      {children}
    </section>
  );
}

export function ModalNovaCrianca({
  edicao,
  aoFechar,
  aoAtualizar,
  aoConcluir,
}: {
  edicao: ViewerEdition;
  aoFechar: () => void;
  aoAtualizar: () => void;
  aoConcluir: (complemento?: string) => void;
}) {
  const tituloId = useId();
  const descricaoId = useId();
  const idadeId = useId();
  const dialogo = useRef<HTMLDivElement>(null);
  const envio = useRef(false);
  const fecharRef = useRef<() => void>(() => undefined);
  const campoAlergia = useRef<HTMLInputElement>(null);
  const campoCondicao = useRef<HTMLInputElement>(null);
  const campoMedicamento = useRef<HTMLInputElement>(null);
  const [formulario, setFormulario] = useState<Formulario>(vazio);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [correspondencias, setCorrespondencias] = useState<
    CorrespondenciaCrianca[]
  >([]);
  const [criancaExistenteId, setCriancaExistenteId] = useState("");
  const [confirmouNova, setConfirmouNova] = useState(false);
  const [descartar, setDescartar] = useState(false);
  const [matriculaId, setMatriculaId] = useState("");
  const turma = previsao(formulario.birthDate, edicao.ageReferenceDate);
  const sujo =
    JSON.stringify(formulario) !== JSON.stringify(vazio) ||
    Boolean(criancaExistenteId || confirmouNova);

  useEffect(() => {
    if (!erro && !aviso && correspondencias.length === 0) return;
    dialogo.current
      ?.querySelector<HTMLElement>("[data-retorno]")
      ?.scrollIntoView({ block: "nearest" });
  }, [erro, aviso, correspondencias.length]);

  useEffect(() => {
    const anterior =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    dialogo.current
      ?.querySelector<HTMLElement>("input, textarea, button")
      ?.focus();
    const aoEscapar = (evento: globalThis.KeyboardEvent) => {
      if (evento.key !== "Escape" || evento.defaultPrevented) return;
      if (
        evento.target instanceof Node &&
        dialogo.current &&
        !dialogo.current.contains(evento.target)
      )
        return;
      evento.preventDefault();
      fecharRef.current();
    };
    document.addEventListener("keydown", aoEscapar);
    return () => {
      document.removeEventListener("keydown", aoEscapar);
      anterior?.focus();
    };
  }, []);

  function alterar<K extends keyof Formulario>(chave: K, valor: Formulario[K]) {
    setFormulario((atual) => ({ ...atual, [chave]: valor }));
    setErros((atual) => ({ ...atual, [chave]: "" }));
    if (
      chave === "fullName" ||
      chave === "birthDate" ||
      chave === "guardianName"
    ) {
      setCriancaExistenteId("");
      setConfirmouNova(false);
      setCorrespondencias([]);
    }
  }

  function definirAlergia(valor: Resposta) {
    setFormulario((atual) => ({
      ...atual,
      alergia: valor,
      alergias: valor === "sim" ? atual.alergias : "",
      observacaoAlergia: valor === "sim" ? atual.observacaoAlergia : "",
    }));
    setErros((atual) => ({ ...atual, alergias: "", observacaoAlergia: "" }));
    if (valor === "sim")
      window.setTimeout(() => campoAlergia.current?.focus(), 0);
  }

  function definirNeuro(valor: Resposta) {
    setFormulario((atual) => ({
      ...atual,
      neuro: valor,
      condicao: valor === "sim" ? atual.condicao : "",
      observacaoNeuro: valor === "sim" ? atual.observacaoNeuro : "",
    }));
    if (valor === "sim")
      window.setTimeout(() => campoCondicao.current?.focus(), 0);
  }

  function definirMedicamento(valor: Resposta) {
    setFormulario((atual) => ({
      ...atual,
      medicamento: valor,
      medicamentos:
        valor === "nao"
          ? []
          : atual.medicamentos.length
            ? atual.medicamentos
            : [medicamentoVazio()],
    }));
    setErros((atual) => {
      const proximo = { ...atual };
      Object.keys(proximo).forEach((chave) => {
        if (chave.startsWith("medicamento.")) delete proximo[chave];
      });
      return proximo;
    });
    if (valor === "sim")
      window.setTimeout(() => campoMedicamento.current?.focus(), 0);
  }

  function pedirFechar() {
    if (enviando) return;
    if (sujo) setDescartar(true);
    else aoFechar();
  }
  fecharRef.current = pedirFechar;

  function aoTeclar(evento: KeyboardEvent<HTMLDivElement>) {
    if (evento.key !== "Tab") return;
    const foco = dialogo.current?.querySelectorAll<HTMLElement>(
      "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [href], [tabindex]:not([tabindex='-1'])",
    );
    if (!foco?.length) return;
    const primeiro = foco[0];
    const ultimo = foco[foco.length - 1];
    if (evento.shiftKey && document.activeElement === primeiro) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && document.activeElement === ultimo) {
      evento.preventDefault();
      primeiro.focus();
    }
  }

  function alterarMedicamento(
    indice: number,
    chave: keyof Medicamento,
    valor: string,
  ) {
    setFormulario((atual) => ({
      ...atual,
      medicamentos: atual.medicamentos.map((med, posicao) =>
        posicao === indice ? { ...med, [chave]: valor } : med,
      ),
    }));
    setErros((atual) => ({ ...atual, [`medicamento.${indice}.${chave}`]: "" }));
  }

  function mostrarErros(campos: Record<string, string>) {
    setErros(campos);
    window.setTimeout(
      () =>
        dialogo.current
          ?.querySelector<HTMLElement>("[aria-invalid='true']")
          ?.focus(),
      0,
    );
  }

  function validarCuidados() {
    const encontrados: Record<string, string> = {};
    if (!formulario.alergia) encontrados.alergia = "Escolha sim ou não.";
    if (!formulario.neuro) encontrados.neuro = "Escolha sim ou não.";
    if (!formulario.medicamento)
      encontrados.medicamento = "Escolha sim ou não.";
    if (formulario.neuro === "sim") {
      const condicao = formulario.condicao.trim();
      const notas = formulario.observacaoNeuro.trim();
      if (condicao.length < 2) encontrados.condicao = "Informe a condição.";
      else if (condicao.length > 160)
        encontrados.condicao = "A condição pode ter até 160 caracteres.";
      if (notas.length > 300)
        encontrados.observacaoNeuro =
          "As observações podem ter até 300 caracteres.";
    }
    if (formulario.alergia === "sim") {
      const texto = formulario.alergias.trim();
      const notas = formulario.observacaoAlergia.trim();
      if (!texto) encontrados.alergias = "Informe qual é a alergia.";
      else if (texto.length > 120)
        encontrados.alergias = "Descreva a alergia em até 120 caracteres.";
      if (notas.length > 300)
        encontrados.observacaoAlergia =
          "As observações podem ter até 300 caracteres.";
      if (!encontrados.alergias && !encontrados.observacaoAlergia) {
        const analisado = restrictionInputSchema.safeParse({
          scope: "FOOD_ALLERGY",
          termId: null,
          originalText: texto,
          notes: notas || null,
        });
        if (!analisado.success)
          encontrados.alergias ??=
            analisado.error.issues[0]?.message ?? "Confira a alergia.";
      }
    }
    if (formulario.medicamento === "sim") {
      formulario.medicamentos.forEach((item, indice) => {
        const analisado = medicationSchema.safeParse(item);
        if (!analisado.success) {
          analisado.error.issues.forEach((issue) => {
            const campo = String(issue.path[0]);
            const mensagem =
              campo === "instructions"
                ? "Informe as observações."
                : issue.message;
            encontrados[`medicamento.${indice}.${campo}`] ??= mensagem;
          });
        }
      });
    }
    return encontrados;
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (envio.current) return;
    setErro("");
    setAviso("");
    const perfil = {
      address: {
        street: formulario.street,
        neighborhood: formulario.neighborhood,
        number: formulario.number,
      },
      neuro:
        formulario.neuro === ""
          ? undefined
          : {
              neuroatypical: formulario.neuro === "sim",
              condition:
                formulario.neuro === "sim" ? formulario.condicao : null,
              notes:
                formulario.neuro === "sim" ? formulario.observacaoNeuro : null,
            },
    };
    const corpo = {
      existingChildId: criancaExistenteId || undefined,
      fullName: formulario.fullName,
      birthDate: formulario.birthDate,
      fatherName: "",
      motherName: "",
      ...perfil,
      guardian: {
        fullName: formulario.guardianName,
        relationship: formulario.relationship,
        phone: formulario.phone,
        secondaryPhone: formulario.secondaryPhone,
      },
    };
    const analisado = childInputSchema.safeParse(corpo);
    const errosCuidados = validarCuidados();
    const campos: Record<string, string> = { ...errosCuidados };
    if (!analisado.success) {
      analisado.error.issues.forEach((issue) => {
        const caminho = issue.path.join(".");
        const chave =
          caminho === "guardian.fullName"
            ? "guardianName"
            : caminho === "guardian.relationship"
              ? "relationship"
              : caminho === "guardian.phone"
                ? "phone"
                : caminho === "guardian.secondaryPhone"
                  ? "secondaryPhone"
                  : caminho === "address.street"
                    ? "street"
                    : caminho === "address.neighborhood"
                      ? "neighborhood"
                      : caminho === "address.number"
                        ? "number"
                        : caminho === "neuro.condition"
                          ? "condicao"
                          : caminho === "neuro.notes"
                            ? "observacaoNeuro"
                            : caminho;
        campos[chave] ??= issue.message;
      });
    }
    if (turma?.bloqueio) campos.birthDate ??= turma.bloqueio;
    if (
      !analisado.success ||
      Object.keys(errosCuidados).length ||
      turma?.bloqueio
    ) {
      mostrarErros(campos);
      return;
    }
    setErros({});
    envio.current = true;
    setEnviando(true);
    let matriculaGarantida = Boolean(matriculaId);
    try {
      let childId = matriculaId;
      if (!childId) {
        if (!criancaExistenteId && !confirmouNova) {
          const previa = await conferirDuplicidade(edicao.id, {
            fullName: analisado.data.fullName,
            birthDate: analisado.data.birthDate,
            fatherName: analisado.data.fatherName,
            motherName: analisado.data.motherName,
            guardianNames: [analisado.data.guardian.fullName],
          });
          if (previa.matches.length) {
            setCorrespondencias(previa.matches);
            setAviso(
              "Encontramos cadastros parecidos. Selecione a criança certa ou confirme que é um cadastro novo.",
            );
            return;
          }
        }
        const criada = await inscreverCrianca(edicao.id, {
          existingChildId: analisado.data.existingChildId,
          fullName: analisado.data.fullName,
          birthDate: analisado.data.birthDate,
          fatherName: "",
          motherName: "",
          address: {
            street: formulario.street,
            neighborhood: formulario.neighborhood,
            number: formulario.number,
          },
          neuro: perfil.neuro,
          guardian: {
            fullName: analisado.data.guardian.fullName,
            relationship: analisado.data.guardian.relationship,
            phone: analisado.data.guardian.phone,
            secondaryPhone: formulario.secondaryPhone,
          },
        });
        childId = criada.childId;
        matriculaGarantida = true;
        setMatriculaId(childId);
      }
      const registraAlergia = formulario.alergia === "sim";
      const registraMedicamento =
        formulario.medicamento === "sim" && formulario.medicamentos.length > 0;
      if (
        registraAlergia ||
        registraMedicamento ||
        perfil.neuro ||
        formulario.street ||
        formulario.neighborhood ||
        formulario.number
      ) {
        await salvarCuidados(edicao.id, childId, {
          address: {
            street: formulario.street,
            neighborhood: formulario.neighborhood,
            number: formulario.number,
          },
          neuro: perfil.neuro,
          medications: registraMedicamento
            ? formulario.medicamentos
            : undefined,
          restrictions: registraAlergia
            ? [
                {
                  scope: "FOOD_ALLERGY",
                  termId: null,
                  originalText: formulario.alergias.trim(),
                  notes: formulario.observacaoAlergia.trim() || null,
                },
              ]
            : undefined,
        });
      }
      aoConcluir();
    } catch (motivo) {
      if (matriculaGarantida) {
        aoAtualizar();
        setErro(
          `A matrícula foi registrada e está aguardando confirmação, mas a alergia ou o medicamento não foram salvos. ${mensagemDeErro(motivo)}`,
        );
      } else {
        setErro(mensagemDeErro(motivo));
      }
      window.setTimeout(
        () =>
          dialogo.current?.querySelector<HTMLElement>("[role=alert]")?.focus(),
        0,
      );
    } finally {
      envio.current = false;
      setEnviando(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[#162b4666] p-3 sm:items-center"
      onMouseDown={pedirFechar}
    >
      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        aria-describedby={descricaoId}
        className="flex max-h-[min(92dvh,52rem)] w-full max-w-3xl flex-col overflow-hidden rounded-[28px] border border-[#d5e6f6] bg-[#f4f8fc] text-foreground shadow-[0_24px_60px_#18324b33]"
        onMouseDown={(evento) => evento.stopPropagation()}
        onKeyDown={aoTeclar}
      >
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={salvar}
          noValidate
        >
          <header className="relative overflow-hidden border-b border-[#d7e6f5] bg-[linear-gradient(120deg,#eef6fd,#ffffff_72%)] px-5 py-5 sm:px-6">
            <span
              aria-hidden
              className="pointer-events-none absolute -top-10 -right-6 size-28 rounded-full bg-[#d7ebfc]"
            />
            <p className="relative text-[11px] font-bold tracking-[0.16em] text-brand">
              NOVA MATRÍCULA
            </p>
            <h2
              id={tituloId}
              className="relative mt-1 text-xl font-bold tracking-[-0.4px] text-[#243b56] sm:text-2xl"
            >
              Realizar nova matrícula
            </h2>
            <p
              id={descricaoId}
              className="relative mt-1 max-w-2xl text-sm leading-relaxed text-[#5d738c]"
            >
              A matrícula entra na edição {edicao.year} aguardando confirmação.
              A participação só é confirmada depois.
            </p>
          </header>
          <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
            <Secao
              icone={<UserRound size={18} aria-hidden />}
              titulo="Dados da criança"
              texto="O nome e o nascimento ficam no cadastro permanente e valem para as próximas edições."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo
                  className="sm:col-span-2"
                  rotulo="Nome completo da criança"
                  erro={erros.fullName}
                >
                  <Entrada
                    required
                    aria-required
                    value={formulario.fullName}
                    onChange={(evento) =>
                      alterar("fullName", evento.target.value)
                    }
                    autoComplete="name"
                  />
                </Campo>
                <Campo
                  rotulo="Data de nascimento"
                  erro={erros.birthDate || turma?.bloqueio || undefined}
                >
                  <SeletorData
                    obrigatorio
                    valor={formulario.birthDate}
                    comecarEm="anos"
                    aoMudar={(valor) => alterar("birthDate", valor)}
                  />
                </Campo>
                <div className="grid gap-1.5">
                  <span
                    id={idadeId}
                    className="text-xs leading-[1.3] font-[550] text-[#687f99]"
                  >
                    Idade na edição
                  </span>
                  <p
                    aria-labelledby={idadeId}
                    aria-live="polite"
                    className="flex min-h-11 items-center rounded-2xl border border-dashed border-[#c5daf0] bg-[#f4f9fd] px-3 text-sm font-semibold text-brand-dark"
                  >
                    {turma
                      ? `${turma.idade} ${turma.idade === 1 ? "ano" : "anos"}`
                      : "Aguardando a data de nascimento"}
                  </p>
                </div>
              </div>
            </Secao>

            <Secao
              icone={<HeartPulse size={18} aria-hidden />}
              titulo="Saúde e informações importantes"
            >
              <div className="grid gap-4">
                <div className="grid gap-4 rounded-2xl border border-[#e3eef8] bg-[#f7fbfe] p-4">
                  <EscolhaSimNao
                    nome="alergia-alimentar"
                    pergunta="A criança possui alergia alimentar?"
                    valor={formulario.alergia}
                    aoMudar={definirAlergia}
                    erro={erros.alergia}
                  />
                  {formulario.alergia === "sim" ? (
                    <div className="grid gap-4">
                      <Campo rotulo="Qual(is)?" erro={erros.alergias}>
                        <Entrada
                          ref={campoAlergia}
                          required
                          aria-required
                          value={formulario.alergias}
                          onChange={(evento) =>
                            alterar("alergias", evento.target.value)
                          }
                        />
                      </Campo>
                      <Campo
                        rotulo="Observações"
                        erro={erros.observacaoAlergia}
                      >
                        <AreaTexto
                          value={formulario.observacaoAlergia}
                          onChange={(evento) =>
                            alterar("observacaoAlergia", evento.target.value)
                          }
                        />
                      </Campo>
                    </div>
                  ) : null}
                </div>

                <div className="grid gap-4 rounded-2xl border border-[#e3eef8] bg-[#f7fbfe] p-4">
                  <EscolhaSimNao
                    nome="neuroatipica"
                    pergunta="A criança possui alguma condição neuroatípica?"
                    valor={formulario.neuro}
                    aoMudar={definirNeuro}
                    erro={erros.neuro}
                  />
                  {formulario.neuro === "sim" ? (
                    <div className="grid gap-4">
                      <Campo rotulo="Qual condição?" erro={erros.condicao}>
                        <Entrada
                          ref={campoCondicao}
                          required
                          aria-required
                          value={formulario.condicao}
                          onChange={(evento) =>
                            alterar("condicao", evento.target.value)
                          }
                        />
                      </Campo>
                      <Campo rotulo="Observações" erro={erros.observacaoNeuro}>
                        <AreaTexto
                          value={formulario.observacaoNeuro}
                          onChange={(evento) =>
                            alterar("observacaoNeuro", evento.target.value)
                          }
                        />
                      </Campo>
                    </div>
                  ) : null}
                </div>

                <div className="grid gap-4 rounded-2xl border border-[#e3eef8] bg-[#f7fbfe] p-4">
                  <EscolhaSimNao
                    nome="medicamento-controlado"
                    pergunta="A criança utiliza medicamento controlado?"
                    valor={formulario.medicamento}
                    aoMudar={definirMedicamento}
                    erro={erros.medicamento}
                  />
                  {formulario.medicamento === "sim" ? (
                    <div className="grid gap-4">
                      {formulario.medicamentos.map((item, indice) => (
                        <div
                          key={`medicamento-${indice}`}
                          className="grid gap-3 rounded-2xl border border-[#d7e6f4] bg-white p-3 sm:grid-cols-2"
                        >
                          <Campo
                            className="sm:col-span-2"
                            rotulo="Qual(is)?"
                            erro={erros[`medicamento.${indice}.name`]}
                          >
                            <Entrada
                              ref={indice === 0 ? campoMedicamento : undefined}
                              required
                              aria-required
                              value={item.name}
                              onChange={(evento) =>
                                alterarMedicamento(
                                  indice,
                                  "name",
                                  evento.target.value,
                                )
                              }
                            />
                          </Campo>
                          <Campo
                            rotulo="Dose"
                            erro={erros[`medicamento.${indice}.dose`]}
                          >
                            <Entrada
                              required
                              aria-required
                              value={item.dose}
                              onChange={(evento) =>
                                alterarMedicamento(
                                  indice,
                                  "dose",
                                  evento.target.value,
                                )
                              }
                            />
                          </Campo>
                          <Campo
                            rotulo="Período"
                            erro={erros[`medicamento.${indice}.period`]}
                          >
                            <Entrada
                              required
                              aria-required
                              value={item.period}
                              onChange={(evento) =>
                                alterarMedicamento(
                                  indice,
                                  "period",
                                  evento.target.value,
                                )
                              }
                            />
                          </Campo>
                          <Campo
                            className="sm:col-span-2"
                            rotulo="Horários"
                            erro={erros[`medicamento.${indice}.schedule`]}
                          >
                            <Entrada
                              required
                              aria-required
                              value={item.schedule}
                              onChange={(evento) =>
                                alterarMedicamento(
                                  indice,
                                  "schedule",
                                  evento.target.value,
                                )
                              }
                            />
                          </Campo>
                          <Campo
                            className="sm:col-span-2"
                            rotulo="Observações"
                            erro={erros[`medicamento.${indice}.instructions`]}
                          >
                            <AreaTexto
                              required
                              aria-required
                              value={item.instructions}
                              onChange={(evento) =>
                                alterarMedicamento(
                                  indice,
                                  "instructions",
                                  evento.target.value,
                                )
                              }
                            />
                          </Campo>
                          {formulario.medicamentos.length > 1 ? (
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() =>
                                setFormulario((atual) => ({
                                  ...atual,
                                  medicamentos: atual.medicamentos.filter(
                                    (_, posicao) => posicao !== indice,
                                  ),
                                }))
                              }
                            >
                              Remover medicamento
                            </Button>
                          ) : null}
                        </div>
                      ))}
                      {formulario.medicamentos.length < 20 ? (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() =>
                            setFormulario((atual) => ({
                              ...atual,
                              medicamentos: [
                                ...atual.medicamentos,
                                medicamentoVazio(),
                              ],
                            }))
                          }
                        >
                          Adicionar outro medicamento
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            </Secao>

            <Secao
              icone={<Phone size={18} aria-hidden />}
              titulo="Dados do responsável"
              texto="Se nome e telefone já existirem, o cadastro reaproveita o responsável em vez de criar outro."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo
                  className="sm:col-span-2"
                  rotulo="Nome do responsável"
                  erro={erros.guardianName}
                >
                  <Entrada
                    required
                    aria-required
                    value={formulario.guardianName}
                    onChange={(evento) =>
                      alterar("guardianName", evento.target.value)
                    }
                    autoComplete="name"
                  />
                </Campo>
                <Campo
                  className="sm:col-span-2"
                  rotulo="Parentesco ou vínculo"
                  erro={erros.relationship}
                >
                  <Entrada
                    required
                    aria-required
                    value={formulario.relationship}
                    onChange={(evento) =>
                      alterar("relationship", evento.target.value)
                    }
                    placeholder="Mãe, pai, avó…"
                  />
                </Campo>
                <Campo rotulo="Telefone principal" erro={erros.phone}>
                  <Entrada
                    required
                    aria-required
                    inputMode="tel"
                    autoComplete="tel"
                    value={formulario.phone}
                    onChange={(evento) =>
                      alterar("phone", mascaraTelefone(evento.target.value))
                    }
                    placeholder="(11) 99999-9999"
                  />
                </Campo>
                <Campo rotulo="Telefone secundário" erro={erros.secondaryPhone}>
                  <Entrada
                    inputMode="tel"
                    autoComplete="tel"
                    value={formulario.secondaryPhone}
                    onChange={(evento) =>
                      alterar(
                        "secondaryPhone",
                        mascaraTelefone(evento.target.value),
                      )
                    }
                    placeholder="(11) 99999-9999"
                  />
                </Campo>
              </div>
            </Secao>

            <Secao icone={<MapPin size={18} aria-hidden />} titulo="Endereço">
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo
                  className="sm:col-span-2"
                  rotulo="Rua"
                  erro={erros.street}
                >
                  <Entrada
                    value={formulario.street}
                    onChange={(evento) =>
                      alterar("street", evento.target.value)
                    }
                    autoComplete="address-line1"
                  />
                </Campo>
                <Campo rotulo="Bairro" erro={erros.neighborhood}>
                  <Entrada
                    value={formulario.neighborhood}
                    onChange={(evento) =>
                      alterar("neighborhood", evento.target.value)
                    }
                  />
                </Campo>
                <Campo rotulo="Número" erro={erros.number}>
                  <Entrada
                    value={formulario.number}
                    onChange={(evento) =>
                      alterar("number", evento.target.value)
                    }
                  />
                </Campo>
              </div>
            </Secao>

            {correspondencias.length > 0 ? (
              <section
                data-retorno
                className="grid gap-3 rounded-[22px] border border-[#c5daf0] bg-white p-4"
              >
                <h3 className="text-sm font-bold text-[#243b56]">
                  Cadastros parecidos
                </h3>
                <p className="text-sm leading-relaxed text-[#526780]">
                  Compare nome e nascimento antes de criar outro registro. A
                  matrícula usa o cadastro escolhido. Alergias e medicamentos já
                  gravados permanecem; o que você informar agora é acrescentado.
                </p>
                {correspondencias.map((item) => (
                  <label
                    key={item.id}
                    className="grid cursor-pointer gap-1 rounded-xl border border-[#e3eef8] bg-[#f7fbfe] px-3 py-2 text-sm"
                  >
                    <span className="font-semibold text-[#243b56]">
                      <input
                        className="mr-2 accent-[#287bcd]"
                        type="radio"
                        name="crianca-existente"
                        checked={criancaExistenteId === item.id}
                        onChange={() => {
                          setCriancaExistenteId(item.id);
                          setConfirmouNova(false);
                        }}
                      />
                      {item.fullName}
                    </span>
                    <span className="text-[#526780]">
                      Nascimento {formatarDataBrasileira(item.birthDate)}.{" "}
                      {item.reasons.join(" ")}
                    </span>
                  </label>
                ))}
                <label className="text-sm font-semibold text-[#243b56]">
                  <input
                    className="mr-2 accent-[#287bcd]"
                    type="radio"
                    name="crianca-existente"
                    checked={confirmouNova}
                    onChange={() => {
                      setConfirmouNova(true);
                      setCriancaExistenteId("");
                    }}
                  />
                  Nenhuma destas. Criar um cadastro novo.
                </label>
              </section>
            ) : null}
            {matriculaId ? (
              <Aviso>
                A matrícula já foi registrada e está aguardando confirmação.
                Salve novamente apenas se a alergia, o medicamento ou o
                complemento do cadastro não tiverem sido gravados.
              </Aviso>
            ) : null}
            {erro || aviso ? (
              <div data-retorno className="grid gap-3">
                {erro ? <Alerta>{erro}</Alerta> : null}
                {aviso ? <Aviso>{aviso}</Aviso> : null}
              </div>
            ) : null}
          </div>
          {descartar ? (
            <div className="grid gap-3 border-t border-[#ead7a4] bg-[#fbf6ea] px-5 py-4 sm:px-6">
              <p className="text-sm text-[#6d5a28]">
                Há alterações que ainda não foram salvas.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDescartar(false)}
                >
                  Continuar editando
                </Button>
                <Button type="button" variant="danger" onClick={aoFechar}>
                  Descartar
                </Button>
              </div>
            </div>
          ) : null}
          <footer className="flex flex-col-reverse gap-2 border-t border-[#e8eef5] bg-white px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <Button
              type="button"
              variant="outline"
              onClick={pedirFechar}
              disabled={enviando}
            >
              Cancelar
            </Button>
            <Button type="submit" loading={enviando}>
              Salvar matrícula
            </Button>
          </footer>
        </form>
      </div>
    </div>
  );
}
