import { useState, type FormEvent } from "react";
import { HeartPulse, MapPin, Phone, Plus, UserRound } from "lucide-react";
import { z } from "zod";
import {
  childAddressSchema,
  medicationSchema,
  neuroInputSchema,
  optionalPhoneSchema,
  personNameSchema,
  phoneSchema,
  restrictionInputSchema,
} from "@colonia/shared";
import { Alerta } from "@/components/ui/Alerta";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/Campo";
import { AreaTexto, Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { formatarDataBrasileira } from "@/lib/datas";
import { mensagemDeErro } from "@/lib/erros";
import { salvarCuidados } from "../criancas.api";
import { rotulosEscopo } from "../criancas.rotulos";
import type {
  CriancaDetalhe,
  CuidadosCrianca,
  TermoRestricao,
} from "../criancas.types";
import { EscolhaSimNao } from "./EscolhaSimNao";

type Resposta = "" | "sim" | "nao";
type Escopo = TermoRestricao["scope"];

type ResponsavelForm = {
  id?: string;
  fullName: string;
  relationship: string;
  phone: string;
  secondaryPhone: string;
};

type MedicamentoForm = {
  id?: string;
  name: string;
  dose: string;
  period: string;
  schedule: string;
  instructions: string;
  removed?: boolean;
};

type RestricaoForm = {
  id?: string;
  scope: Escopo;
  texto: string;
  notes: string;
  termId: string | null;
  rotuloInicial: string;
  removed?: boolean;
};

const escopos = (Object.entries(rotulosEscopo) as Array<[Escopo, string]>).map(
  ([valor, rotulo]) => ({ valor, rotulo }),
);

const esquema = z
  .object({
    fullName: personNameSchema,
    address: childAddressSchema,
    neuro: neuroInputSchema.optional(),
    guardians: z
      .array(
        z.object({
          id: z.uuid().optional(),
          fullName: personNameSchema,
          relationship: z
            .string()
            .trim()
            .min(2, "Informe o parentesco.")
            .max(40, "O parentesco pode ter até 40 caracteres."),
          phone: phoneSchema,
          secondaryPhone: optionalPhoneSchema.optional(),
        }),
      )
      .max(6),
    medications: z.array(medicationSchema).max(20),
    restrictions: z.array(restrictionInputSchema).max(30),
  })
  .strict();

function medicamentoVazio(): MedicamentoForm {
  return { name: "", dose: "", period: "", schedule: "", instructions: "" };
}

function restricaoVazia(): RestricaoForm {
  return {
    scope: "FOOD_ALLERGY",
    texto: "",
    notes: "",
    termId: null,
    rotuloInicial: "",
  };
}

function responsavelDe(detalhe: CriancaDetalhe): ResponsavelForm[] {
  if (!detalhe.guardians.length)
    return [{ fullName: "", relationship: "", phone: "", secondaryPhone: "" }];
  return detalhe.guardians.map((item) => ({
    id: item.id,
    fullName: item.fullName,
    relationship: item.relationship,
    phone: item.phone,
    secondaryPhone: item.secondaryPhone ?? "",
  }));
}

function medicamentosDe(detalhe: CriancaDetalhe): MedicamentoForm[] {
  return detalhe.medications.map((item) => ({
    id: item.id,
    name: item.name,
    dose: item.dose,
    period: item.period,
    schedule: item.schedule,
    instructions: item.instructions,
  }));
}

function restricoesDe(detalhe: CriancaDetalhe): RestricaoForm[] {
  return detalhe.restrictions.map((item) => ({
    id: item.id,
    scope: item.scope ?? "FOOD_ALLERGY",
    texto: item.originalText || item.label,
    notes: item.notes ?? "",
    termId: item.termId ?? null,
    rotuloInicial: item.label,
  }));
}

function chaveDoErro(caminho: PropertyKey[]) {
  const [raiz, indice, campo] = caminho;
  if (raiz === "fullName") return "fullName";
  if (raiz === "address" && typeof indice === "string") return indice;
  if (raiz === "neuro" && indice === "condition") return "condicao";
  if (raiz === "neuro" && indice === "notes") return "observacaoNeuro";
  if (raiz === "guardians" && typeof indice === "number")
    return `responsavel.${indice}.${String(campo)}`;
  if (raiz === "medications" && typeof indice === "number")
    return `medicamento.${indice}.${String(campo)}`;
  if (raiz === "restrictions" && typeof indice === "number") {
    const nome = campo === "originalText" ? "texto" : String(campo);
    return `restricao.${indice}.${nome}`;
  }
  return String(raiz ?? "formulario");
}

function responsavelPreenchido(item: ResponsavelForm) {
  return Boolean(
    item.id ||
    item.fullName.trim() ||
    item.relationship.trim() ||
    item.phone.trim() ||
    item.secondaryPhone.trim(),
  );
}

export function FormularioFicha({
  edicaoId,
  detalhe,
  aoCancelar,
  aoSalvar,
}: {
  edicaoId: string;
  detalhe: CriancaDetalhe;
  aoCancelar: () => void;
  aoSalvar: () => void;
}) {
  const [fullName, setFullName] = useState(detalhe.fullName);
  const [street, setStreet] = useState(detalhe.address?.street ?? "");
  const [neighborhood, setNeighborhood] = useState(
    detalhe.address?.neighborhood ?? "",
  );
  const [number, setNumber] = useState(detalhe.address?.number ?? "");
  const [responsaveis, setResponsaveis] = useState(() =>
    responsavelDe(detalhe),
  );
  const [neuro, setNeuro] = useState<Resposta>(
    detalhe.neuroatypical == null ? "" : detalhe.neuroatypical ? "sim" : "nao",
  );
  const [condicao, setCondicao] = useState(detalhe.neuroCondition ?? "");
  const [observacaoNeuro, setObservacaoNeuro] = useState(
    detalhe.neuroNotes ?? "",
  );
  const [medicamento, setMedicamento] = useState<Resposta>(
    detalhe.medications.length ? "sim" : "nao",
  );
  const [medicamentos, setMedicamentos] = useState<MedicamentoForm[]>(() =>
    detalhe.medications.length ? medicamentosDe(detalhe) : [medicamentoVazio()],
  );
  const [alergia, setAlergia] = useState<Resposta>(
    detalhe.restrictions.length ? "sim" : "nao",
  );
  const [restricoes, setRestricoes] = useState<RestricaoForm[]>(() =>
    detalhe.restrictions.length ? restricoesDe(detalhe) : [restricaoVazia()],
  );
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  function alterarResponsavel(
    indice: number,
    campo: keyof ResponsavelForm,
    valor: string,
  ) {
    setResponsaveis((atual) =>
      atual.map((item, posicao) =>
        posicao === indice ? { ...item, [campo]: valor } : item,
      ),
    );
  }

  function alterarMedicamento(
    indice: number,
    campo: keyof MedicamentoForm,
    valor: string,
  ) {
    setMedicamentos((atual) =>
      atual.map((item, posicao) =>
        posicao === indice ? { ...item, [campo]: valor } : item,
      ),
    );
  }

  function alterarRestricao(
    indice: number,
    campo: keyof RestricaoForm,
    valor: string,
  ) {
    setRestricoes((atual) =>
      atual.map((item, posicao) =>
        posicao === indice ? { ...item, [campo]: valor } : item,
      ),
    );
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (enviando) return;
    const medicamentosVisiveis =
      medicamento === "sim" ? medicamentos.filter((item) => !item.removed) : [];
    const restricoesVisiveis =
      alergia === "sim" ? restricoes.filter((item) => !item.removed) : [];
    const campos: Record<string, string> = {};
    if (medicamento === "sim" && !medicamentosVisiveis.length)
      campos.medicamento = "Informe o medicamento.";
    if (alergia === "sim" && !restricoesVisiveis.length)
      campos.alergia = "Informe a restrição.";
    const analisado = esquema.safeParse({
      fullName,
      address: { street, neighborhood, number },
      neuro:
        neuro === ""
          ? undefined
          : {
              neuroatypical: neuro === "sim",
              condition: neuro === "sim" ? condicao : null,
              notes: neuro === "sim" ? observacaoNeuro : null,
            },
      guardians: responsaveis.filter(responsavelPreenchido).map((item) => ({
        id: item.id,
        fullName: item.fullName,
        relationship: item.relationship,
        phone: item.phone,
        secondaryPhone: item.secondaryPhone,
      })),
      medications: medicamentosVisiveis,
      restrictions: restricoesVisiveis.map((item) => {
        const manteveTermo =
          Boolean(item.termId) &&
          item.texto.trim() === item.rotuloInicial.trim();
        return {
          id: item.id,
          scope: item.scope,
          termId: manteveTermo ? item.termId : null,
          originalText: manteveTermo ? null : item.texto,
          notes: item.notes,
        };
      }),
    });
    if (!analisado.success) {
      analisado.error.issues.forEach((issue) => {
        const chave = chaveDoErro(issue.path);
        campos[chave] ??= issue.message;
      });
    }
    if (!analisado.success || Object.keys(campos).length) {
      setErros(campos);
      setErro("");
      return;
    }
    const medicamentosEncerrados = (
      medicamento === "nao"
        ? medicamentos.filter((item) => item.id)
        : medicamentos.filter((item) => item.removed && item.id)
    ).map((item) => ({
      id: item.id,
      name: item.name,
      dose: item.dose,
      period: item.period,
      schedule: item.schedule,
      instructions: item.instructions,
      removed: true as const,
    }));
    const restricoesEncerradas = (
      alergia === "nao"
        ? restricoes.filter((item) => item.id)
        : restricoes.filter((item) => item.removed && item.id)
    ).map((item) => ({
      id: item.id,
      scope: item.scope,
      termId: item.termId,
      originalText: item.termId ? null : item.texto || item.rotuloInicial,
      notes: item.notes || null,
      removed: true as const,
    }));
    const corpoBase: CuidadosCrianca = {
      fullName: analisado.data.fullName,
      address: { street, neighborhood, number },
      ...(neuro === ""
        ? {}
        : {
            neuro: {
              neuroatypical: neuro === "sim",
              condition: neuro === "sim" ? condicao : null,
              notes: neuro === "sim" ? observacaoNeuro : null,
            },
          }),
      medications: [
        ...(medicamento === "sim" ? analisado.data.medications : []),
        ...medicamentosEncerrados,
      ],
      restrictions: [
        ...(alergia === "sim"
          ? analisado.data.restrictions.map((item) => ({
              id: item.id,
              scope: item.scope,
              termId: item.termId ?? null,
              originalText: item.originalText ?? null,
              notes: item.notes ?? null,
            }))
          : []),
        ...restricoesEncerradas,
      ],
    };
    const responsaveisValidos = analisado.data.guardians;
    const pedidos: CuidadosCrianca[] = [
      responsaveisValidos[0]
        ? { ...corpoBase, guardian: responsaveisValidos[0] }
        : corpoBase,
    ];
    responsaveisValidos
      .slice(1)
      .forEach((guardian) => pedidos.push({ guardian }));
    setErros({});
    setErro("");
    setEnviando(true);
    try {
      for (const pedido of pedidos)
        await salvarCuidados(edicaoId, detalhe.id, pedido);
      aoSalvar();
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      setEnviando(false);
    }
  }

  const medicamentosVisiveis = medicamentos
    .map((item, indice) => ({ item, indice }))
    .filter(({ item }) => !item.removed);
  const restricoesVisiveis = restricoes
    .map((item, indice) => ({ item, indice }))
    .filter(({ item }) => !item.removed);

  return (
    <form className="grid gap-4" onSubmit={salvar} noValidate>
      {erro ? <Alerta>{erro}</Alerta> : null}
      <section className="rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand">
            <UserRound className="size-4" aria-hidden />
          </span>
          <h2 className="text-sm font-bold tracking-[-0.2px] text-[#243b56]">
            Identificação e endereço
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            className="sm:col-span-2"
            rotulo="Nome completo"
            erro={erros.fullName}
          >
            <Entrada
              required
              aria-required
              value={fullName}
              onChange={(evento) => setFullName(evento.target.value)}
              autoComplete="name"
            />
          </Campo>
          <div className="grid gap-1.5">
            <span className="text-xs leading-[1.3] font-[550] text-[#687f99]">
              Data de nascimento
            </span>
            <p className="flex min-h-11 items-center rounded-2xl border border-dashed border-[#c5daf0] bg-[#f4f9fd] px-3 text-sm font-semibold text-brand-dark">
              {formatarDataBrasileira(detalhe.birthDate)}
            </p>
            <p className="text-sm text-muted-foreground">
              A data permanece como foi cadastrada, porque ela define a idade e
              a turma.
            </p>
          </div>
          <Campo rotulo="Rua" erro={erros.street}>
            <Entrada
              value={street}
              onChange={(evento) => setStreet(evento.target.value)}
              autoComplete="address-line1"
            />
          </Campo>
          <Campo rotulo="Número" erro={erros.number}>
            <Entrada
              value={number}
              onChange={(evento) => setNumber(evento.target.value)}
            />
          </Campo>
          <Campo rotulo="Bairro" erro={erros.neighborhood}>
            <Entrada
              value={neighborhood}
              onChange={(evento) => setNeighborhood(evento.target.value)}
            />
          </Campo>
        </div>
      </section>

      <section className="rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand">
            <Phone className="size-4" aria-hidden />
          </span>
          <h2 className="text-sm font-bold tracking-[-0.2px] text-[#243b56]">
            Responsáveis
          </h2>
        </div>
        <div className="grid gap-3">
          {responsaveis.map((item, indice) => (
            <div
              key={item.id ?? `novo-${indice}`}
              className="grid gap-4 rounded-2xl border border-[#e8eef5] bg-[#f8fbfe] p-3 sm:grid-cols-2"
            >
              <Campo
                className="sm:col-span-2"
                rotulo="Nome do responsável"
                erro={erros[`responsavel.${indice}.fullName`]}
              >
                <Entrada
                  required={Boolean(item.id)}
                  value={item.fullName}
                  onChange={(evento) =>
                    alterarResponsavel(indice, "fullName", evento.target.value)
                  }
                  autoComplete="name"
                />
              </Campo>
              <Campo
                rotulo="Parentesco"
                erro={erros[`responsavel.${indice}.relationship`]}
              >
                <Entrada
                  required={Boolean(item.id)}
                  value={item.relationship}
                  onChange={(evento) =>
                    alterarResponsavel(
                      indice,
                      "relationship",
                      evento.target.value,
                    )
                  }
                />
              </Campo>
              <Campo
                rotulo="Telefone"
                erro={erros[`responsavel.${indice}.phone`]}
              >
                <Entrada
                  required={Boolean(item.id)}
                  inputMode="tel"
                  autoComplete="tel"
                  value={item.phone}
                  onChange={(evento) =>
                    alterarResponsavel(indice, "phone", evento.target.value)
                  }
                />
              </Campo>
              <Campo
                className="sm:col-span-2"
                rotulo="Telefone secundário"
                erro={erros[`responsavel.${indice}.secondaryPhone`]}
              >
                <Entrada
                  inputMode="tel"
                  autoComplete="tel"
                  value={item.secondaryPhone}
                  onChange={(evento) =>
                    alterarResponsavel(
                      indice,
                      "secondaryPhone",
                      evento.target.value,
                    )
                  }
                />
              </Campo>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#eaf3fc] text-brand">
            <HeartPulse className="size-4" aria-hidden />
          </span>
          <h2 className="text-sm font-bold tracking-[-0.2px] text-[#243b56]">
            Saúde e cuidados
          </h2>
        </div>
        <div className="grid gap-4">
          <div className="grid gap-4 rounded-2xl border border-[#e3eef8] bg-[#f7fbfe] p-4">
            <EscolhaSimNao
              nome="neuro-ficha"
              pergunta="A criança possui alguma condição neuroatípica?"
              valor={neuro}
              aoMudar={setNeuro}
              erro={erros.neuro}
            />
            {neuro === "sim" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo rotulo="Qual condição?" erro={erros.condicao}>
                  <Entrada
                    required
                    aria-required
                    value={condicao}
                    onChange={(evento) => setCondicao(evento.target.value)}
                  />
                </Campo>
                <Campo rotulo="Observações" erro={erros.observacaoNeuro}>
                  <AreaTexto
                    value={observacaoNeuro}
                    onChange={(evento) =>
                      setObservacaoNeuro(evento.target.value)
                    }
                  />
                </Campo>
              </div>
            ) : null}
          </div>
          <div className="grid gap-4 rounded-2xl border border-[#e3eef8] bg-[#f7fbfe] p-4">
            <EscolhaSimNao
              nome="alergia-ficha"
              pergunta="A criança possui restrição ou alergia?"
              valor={alergia}
              aoMudar={(valor) => {
                setAlergia(valor);
                if (
                  valor === "sim" &&
                  !restricoes.some((item) => !item.removed)
                )
                  setRestricoes((atual) => [...atual, restricaoVazia()]);
              }}
              erro={erros.alergia}
            />
            {alergia === "sim" ? (
              <div className="grid gap-3">
                {restricoesVisiveis.map(({ item, indice }, posicao) => (
                  <div
                    key={item.id ?? `restricao-${indice}`}
                    className="grid gap-3 rounded-2xl border border-[#d7e6f4] bg-white p-3 sm:grid-cols-2"
                  >
                    <Campo
                      rotulo="Tipo"
                      erro={erros[`restricao.${posicao}.scope`]}
                    >
                      <Seletor
                        valor={item.scope}
                        aoMudar={(valor) =>
                          alterarRestricao(indice, "scope", valor)
                        }
                        opcoes={escopos}
                      />
                    </Campo>
                    <Campo
                      rotulo="Descrição"
                      erro={erros[`restricao.${posicao}.texto`]}
                    >
                      <Entrada
                        required
                        aria-required
                        value={item.texto}
                        onChange={(evento) =>
                          alterarRestricao(indice, "texto", evento.target.value)
                        }
                      />
                    </Campo>
                    <Campo
                      className="sm:col-span-2"
                      rotulo="Observações"
                      erro={erros[`restricao.${posicao}.notes`]}
                    >
                      <AreaTexto
                        value={item.notes}
                        onChange={(evento) =>
                          alterarRestricao(indice, "notes", evento.target.value)
                        }
                      />
                    </Campo>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-8 min-h-8 justify-self-start px-2 text-xs"
                      onClick={() =>
                        setRestricoes((atual) =>
                          item.id
                            ? atual.map((restricao, posicao) =>
                                posicao === indice
                                  ? { ...restricao, removed: true }
                                  : restricao,
                              )
                            : atual.filter((_, posicao) => posicao !== indice),
                        )
                      }
                    >
                      Remover restrição
                    </Button>
                  </div>
                ))}
                {restricoesVisiveis.length < 30 ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-8 min-h-8 justify-self-start px-3 text-xs"
                    onClick={() =>
                      setRestricoes((atual) => [...atual, restricaoVazia()])
                    }
                  >
                    <Plus aria-hidden />
                    Adicionar restrição
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
          <div className="grid gap-4 rounded-2xl border border-[#e3eef8] bg-[#f7fbfe] p-4">
            <EscolhaSimNao
              nome="medicamento-ficha"
              pergunta="A criança utiliza medicamento?"
              valor={medicamento}
              aoMudar={(valor) => {
                setMedicamento(valor);
                if (
                  valor === "sim" &&
                  !medicamentos.some((item) => !item.removed)
                )
                  setMedicamentos((atual) => [...atual, medicamentoVazio()]);
              }}
              erro={erros.medicamento}
            />
            {medicamento === "sim" ? (
              <div className="grid gap-3">
                {medicamentosVisiveis.map(({ item, indice }, posicao) => (
                  <div
                    key={item.id ?? `medicamento-${indice}`}
                    className="grid gap-3 rounded-2xl border border-[#d7e6f4] bg-white p-3 sm:grid-cols-2"
                  >
                    <Campo
                      className="sm:col-span-2"
                      rotulo="Medicamento"
                      erro={erros[`medicamento.${posicao}.name`]}
                    >
                      <Entrada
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
                      erro={erros[`medicamento.${posicao}.dose`]}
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
                      erro={erros[`medicamento.${posicao}.period`]}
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
                      erro={erros[`medicamento.${posicao}.schedule`]}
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
                      rotulo="Orientações"
                      erro={erros[`medicamento.${posicao}.instructions`]}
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
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-8 min-h-8 justify-self-start px-2 text-xs"
                      onClick={() =>
                        setMedicamentos((atual) =>
                          item.id
                            ? atual.map((registro, posicao) =>
                                posicao === indice
                                  ? { ...registro, removed: true }
                                  : registro,
                              )
                            : atual.filter((_, posicao) => posicao !== indice),
                        )
                      }
                    >
                      Remover medicamento
                    </Button>
                  </div>
                ))}
                {medicamentosVisiveis.length < 20 ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-8 min-h-8 justify-self-start px-3 text-xs"
                    onClick={() =>
                      setMedicamentos((atual) => [...atual, medicamentoVazio()])
                    }
                  >
                    <Plus aria-hidden />
                    Adicionar medicamento
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </section>
      <div className="flex flex-col sm:flex-row gap-2">
        <Button
          type="submit"
          loading={enviando}
          className="h-9 min-h-9 rounded-full px-4 text-sm w-full"
        >
          Salvar alterações
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-9 min-h-9 rounded-full px-4 text-sm w-full"
          disabled={enviando}
          onClick={aoCancelar}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}
