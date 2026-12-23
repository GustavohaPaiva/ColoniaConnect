import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  isFinanceTeamName,
  nomeCombina,
  participationFunctionLabels,
  participationFunctions,
  type DistributionInput,
  type DistributionParticipation,
  type DistributionPerson,
  type DistributionSnapshot,
  type ParticipationActivationInput,
  type ParticipationChangeInput,
  type ParticipationFunction,
} from "@colonia/shared";
import { Alerta } from "@/components/ui/Alerta";
import { Campo } from "@/components/ui/Campo";
import { Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { Button } from "@/components/ui/button";
import { mensagemDeErro } from "@/lib/erros";
import { cn } from "@/lib/utils";
import {
  coordenadorAtivoNoDestino,
  jaParticipaAtivo,
  opcoesFuncao,
} from "../distribuicao.apresentacao";
import { DialogoEdicao } from "./ModalOrganizacao";

const funcoesSemCoordenacao = participationFunctions.filter(
  (funcao) => funcao !== "COORDINATOR",
);

function localizar(dados: DistributionSnapshot, participacaoId: string) {
  for (const pessoa of dados.people) {
    const participacao = pessoa.participations.find(
      (item) => item.id === participacaoId,
    );
    if (participacao) return { pessoa, participacao };
  }
  return null;
}

function fraseDestino(participacao: DistributionParticipation) {
  const tipo =
    participacao.destination.kind === "classroom" ? "da turma" : "da equipe";
  return `${tipo} ${participacao.destination.name}`;
}

function PainelSubstituicao({
  nome,
  destino,
  remover,
  funcao,
  aoRemover,
  aoFuncao,
}: {
  nome: string;
  destino: string;
  remover: boolean;
  funcao: ParticipationFunction;
  aoRemover: (valor: boolean) => void;
  aoFuncao: (valor: ParticipationFunction) => void;
}) {
  const grupo = useId();
  return (
    <fieldset className="grid gap-3 rounded-2xl border border-[#f0dfc2] bg-[#fff8ef] p-3">
      <legend className="px-1 text-sm font-semibold text-[#8a5a12]">
        {nome} é o coordenador {destino} e será substituído.
      </legend>
      <label className="flex items-center gap-2 text-sm font-semibold text-[#243b56]">
        <input
          type="radio"
          name={grupo}
          checked={!remover}
          onChange={() => aoRemover(false)}
        />
        Definir nova função
      </label>
      {remover ? null : (
        <Seletor
          valor={funcao}
          aoMudar={(valor) => {
            const escolhida = funcoesSemCoordenacao.find(
              (item) => item === valor,
            );
            if (escolhida) aoFuncao(escolhida);
          }}
          opcoes={funcoesSemCoordenacao.map((item) => ({
            valor: item,
            rotulo: participationFunctionLabels[item],
          }))}
          rotuloAcessivel="Nova função de quem será substituído"
        />
      )}
      <label className="flex items-center gap-2 text-sm font-semibold text-[#243b56]">
        <input
          type="radio"
          name={grupo}
          checked={remover}
          onChange={() => aoRemover(true)}
        />
        Remover participação
      </label>
    </fieldset>
  );
}

function Rodape({
  enviando,
  aoFechar,
  children,
}: {
  enviando: boolean;
  aoFechar: () => void;
  children: ReactNode;
}) {
  return (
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
      {children}
    </footer>
  );
}

export function ModalDistribuir({
  dados,
  selecionadosIniciais,
  aoFechar,
  aoConfirmar,
}: {
  dados: DistributionSnapshot;
  selecionadosIniciais: string[];
  aoFechar: () => void;
  aoConfirmar: (corpo: DistributionInput) => Promise<void>;
}) {
  const [busca, setBusca] = useState("");
  const [marcados, setMarcados] = useState(selecionadosIniciais);
  const [tipo, setTipo] = useState<"classroom" | "team">("classroom");
  const [destinoId, setDestinoId] = useState("");
  const [funcao, setFuncao] = useState<"" | ParticipationFunction>("");
  const [remover, setRemover] = useState(false);
  const [novaFuncao, setNovaFuncao] =
    useState<ParticipationFunction>("VOLUNTEER");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const envio = useRef(false);
  const destino = destinoId ? { kind: tipo, id: destinoId } : null;
  const escolhidos = dados.people.filter(
    (pessoa) =>
      marcados.includes(pessoa.volunteerId) &&
      !jaParticipaAtivo(pessoa, destino),
  );
  const coordenador = coordenadorAtivoNoDestino(dados.people, destino);
  const precisaSubstituir =
    funcao === "COORDINATOR" &&
    Boolean(coordenador) &&
    escolhidos.every(
      (pessoa) => pessoa.volunteerId !== coordenador?.volunteerId,
    );
  const muitosCoordenadores = funcao === "COORDINATOR" && escolhidos.length > 1;
  const pronto = Boolean(
    destino && funcao && escolhidos.length && !muitosCoordenadores,
  );
  const opcoes = (
    tipo === "classroom"
      ? dados.classrooms
      : dados.teams.filter((equipe) => !isFinanceTeamName(equipe.name))
  )
    .filter((item) => item.active)
    .map((item) => ({ valor: item.id, rotulo: item.name }));
  const destinoNome =
    opcoes.find((item) => item.valor === destinoId)?.rotulo ?? "";
  const visiveis = dados.people.filter((pessoa) =>
    nomeCombina(pessoa.fullName, busca),
  );

  function escolherTipo(proximo: "classroom" | "team") {
    if (proximo === tipo) return;
    setTipo(proximo);
    setDestinoId("");
  }

  function escolherDestino(id: string) {
    setDestinoId(id);
    const proximo = { kind: tipo, id };
    setMarcados((atual) =>
      atual.filter((volunteerId) => {
        const pessoa = dados.people.find(
          (item) => item.volunteerId === volunteerId,
        );
        return pessoa ? !jaParticipaAtivo(pessoa, proximo) : false;
      }),
    );
  }

  async function confirmar(evento: FormEvent) {
    evento.preventDefault();
    if (envio.current || !pronto || !destino || !funcao) return;
    envio.current = true;
    setEnviando(true);
    setErro("");
    try {
      await aoConfirmar({
        volunteerIds: escolhidos.map((pessoa) => pessoa.volunteerId),
        destination: destino,
        participationFunction: funcao,
        ...(precisaSubstituir && coordenador
          ? {
              replacement: {
                participationId: coordenador.participationId,
                participationFunction: remover ? null : novaFuncao,
              },
            }
          : {}),
      });
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      envio.current = false;
      setEnviando(false);
    }
  }

  const aviso = !destinoId
    ? "Escolha a turma ou a equipe."
    : !funcao
      ? "Escolha a função."
      : muitosCoordenadores
        ? "A função Coordenador aceita uma pessoa por destino."
        : escolhidos.length === 0
          ? "Selecione ao menos um voluntário que ainda não participa deste destino."
          : "";

  return (
    <DialogoEdicao
      identificacao="DISTRIBUIR"
      titulo="Distribuir voluntários"
      descricao="A distribuição não cria conta, não concede permissão e não envia senha. A pessoa pode coordenar sem login."
      aoFechar={aoFechar}
      enviando={enviando}
      ampla
    >
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={confirmar}
        noValidate
      >
        <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          <Campo rotulo="Buscar voluntário">
            <Entrada
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              placeholder="Nome do voluntário"
              aria-label="Pesquisar voluntários cadastrados"
            />
          </Campo>
          <div
            className="grid max-h-56 gap-2 overflow-y-auto"
            role="group"
            aria-label="Voluntários cadastrados"
          >
            {visiveis.length === 0 ? (
              <p className="text-sm text-[#6d8298]">
                Nenhum voluntário com esse nome.
              </p>
            ) : (
              visiveis.map((pessoa) => {
                const impedido = jaParticipaAtivo(pessoa, destino);
                const marcado = marcados.includes(pessoa.volunteerId);
                return (
                  <label
                    key={pessoa.volunteerId}
                    className={cn(
                      "flex items-start gap-3 rounded-2xl border px-3 py-2",
                      impedido
                        ? "border-[#e2e9f1] bg-[#f8fafc] text-[#66707c]"
                        : "border-[#e2e9f1] bg-white text-[#243b56]",
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={marcado && !impedido}
                      disabled={impedido}
                      onChange={() =>
                        setMarcados((atual) =>
                          atual.includes(pessoa.volunteerId)
                            ? atual.filter(
                                (item) => item !== pessoa.volunteerId,
                              )
                            : [...atual, pessoa.volunteerId],
                        )
                      }
                    />
                    <span>
                      <span className="block text-sm font-semibold">
                        {pessoa.fullName}
                      </span>
                      {impedido ? (
                        <span className="block text-xs">
                          Já participa deste destino
                        </span>
                      ) : null}
                    </span>
                  </label>
                );
              })
            )}
          </div>
          <p className="text-sm text-[#6d8298]">
            {escolhidos.length === 1
              ? "1 pessoa selecionada"
              : `${escolhidos.length} pessoas selecionadas`}
          </p>
          <div
            role="group"
            aria-label="Tipo de destino"
            className="flex flex-wrap gap-2"
          >
            {(
              [
                { id: "classroom", rotulo: "Turma" },
                { id: "team", rotulo: "Equipe" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={tipo === item.id}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm font-semibold",
                  tipo === item.id
                    ? "border-brand bg-[#eaf3fc] text-brand-dark"
                    : "border-[#e2e9f1] bg-white text-[#526780]",
                )}
                onClick={() => escolherTipo(item.id)}
              >
                {item.rotulo}
              </button>
            ))}
          </div>
          <Campo rotulo={tipo === "classroom" ? "Turma ativa" : "Equipe ativa"}>
            <Seletor
              valor={destinoId}
              aoMudar={escolherDestino}
              opcoes={[{ valor: "", rotulo: "Selecione…" }, ...opcoes]}
              placeholder="Selecione…"
            />
          </Campo>
          <Campo rotulo="Função">
            <Seletor
              valor={funcao}
              aoMudar={(valor) =>
                setFuncao(
                  opcoesFuncao.some((item) => item.id === valor)
                    ? (valor as ParticipationFunction)
                    : "",
                )
              }
              opcoes={[
                { valor: "", rotulo: "Selecione…" },
                ...opcoesFuncao.map((item) => ({
                  valor: item.id,
                  rotulo: item.rotulo,
                })),
              ]}
              placeholder="Selecione…"
            />
          </Campo>
          {precisaSubstituir && coordenador ? (
            <PainelSubstituicao
              nome={coordenador.fullName}
              destino={
                tipo === "classroom"
                  ? `da turma ${destinoNome}`
                  : `da equipe ${destinoNome}`
              }
              remover={remover}
              funcao={novaFuncao}
              aoRemover={setRemover}
              aoFuncao={setNovaFuncao}
            />
          ) : null}
          {aviso ? <p className="text-sm text-[#6d8298]">{aviso}</p> : null}
          {erro ? <Alerta>{erro}</Alerta> : null}
        </div>
        <Rodape enviando={enviando} aoFechar={aoFechar}>
          <Button
            type="submit"
            className="w-full"
            loading={enviando}
            disabled={!pronto}
          >
            {precisaSubstituir && pronto
              ? "Confirmar substituição"
              : "Confirmar distribuição"}
          </Button>
        </Rodape>
      </form>
    </DialogoEdicao>
  );
}

export function ModalAlterarParticipacao({
  dados,
  participacaoId,
  modo,
  aoFechar,
  aoConfirmar,
}: {
  dados: DistributionSnapshot;
  participacaoId: string;
  modo: "funcao" | "destino";
  aoFechar: () => void;
  aoConfirmar: (corpo: ParticipationChangeInput) => Promise<void>;
}) {
  const encontrada = localizar(dados, participacaoId);
  const [tipo, setTipo] = useState<"classroom" | "team">(
    encontrada?.participacao.destination.kind ?? "classroom",
  );
  const [destinoId, setDestinoId] = useState(
    modo === "funcao" ? (encontrada?.participacao.destination.id ?? "") : "",
  );
  const [funcao, setFuncao] = useState<ParticipationFunction>(
    encontrada?.participacao.participationFunction ?? "VOLUNTEER",
  );
  const [remover, setRemover] = useState(false);
  const [novaFuncao, setNovaFuncao] =
    useState<ParticipationFunction>("VOLUNTEER");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const envio = useRef(false);
  if (!encontrada) return null;
  const { pessoa, participacao } = encontrada;
  const destinoAtual = participacao.destination;
  const destino =
    modo === "funcao"
      ? { kind: destinoAtual.kind, id: destinoAtual.id }
      : destinoId
        ? { kind: tipo, id: destinoId }
        : null;
  const coordenador = coordenadorAtivoNoDestino(dados.people, destino);
  const viraCoordenador =
    participacao.active &&
    funcao === "COORDINATOR" &&
    coordenador != null &&
    coordenador.volunteerId !== pessoa.volunteerId;
  const opcoes = (
    tipo === "classroom"
      ? dados.classrooms
      : dados.teams.filter((equipe) => !isFinanceTeamName(equipe.name))
  )
    .filter(
      (item) =>
        item.active &&
        !(item.id === destinoAtual.id && tipo === destinoAtual.kind),
    )
    .map((item) => ({ valor: item.id, rotulo: item.name }));
  const destinoNome =
    modo === "funcao"
      ? destinoAtual.name
      : (opcoes.find((item) => item.valor === destinoId)?.rotulo ?? "");
  const inalterado =
    modo === "funcao" && funcao === participacao.participationFunction;
  const pronto = Boolean(destino && !inalterado);

  function escolherTipo(proximo: "classroom" | "team") {
    if (proximo === tipo) return;
    setTipo(proximo);
    setDestinoId("");
  }

  async function confirmar(evento: FormEvent) {
    evento.preventDefault();
    if (envio.current || !pronto || !destino) return;
    envio.current = true;
    setEnviando(true);
    setErro("");
    try {
      await aoConfirmar({
        participationFunction: funcao,
        destination: destino,
        ...(viraCoordenador && coordenador
          ? {
              replacement: {
                participationId: coordenador.participationId,
                participationFunction: remover ? null : novaFuncao,
              },
            }
          : {}),
      });
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      envio.current = false;
      setEnviando(false);
    }
  }

  return (
    <DialogoEdicao
      identificacao={modo === "funcao" ? "FUNÇÃO" : "DESTINO"}
      titulo={modo === "funcao" ? "Alterar função" : "Alterar destino"}
      descricao={`${pessoa.fullName} permanece na mesma participação. A conta e as permissões não mudam.`}
      aoFechar={aoFechar}
      enviando={enviando}
    >
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={confirmar}
        noValidate
      >
        <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          {modo === "funcao" ? (
            <>
              <p className="text-sm text-[#5d738c]">
                Destino atual:{" "}
                {participacao.destination.kind === "classroom"
                  ? "turma"
                  : "equipe"}{" "}
                {participacao.destination.name}.
              </p>
              <Campo rotulo="Função">
                <Seletor
                  valor={funcao}
                  aoMudar={(valor) => {
                    if (opcoesFuncao.some((item) => item.id === valor))
                      setFuncao(valor as ParticipationFunction);
                  }}
                  opcoes={opcoesFuncao.map((item) => ({
                    valor: item.id,
                    rotulo: item.rotulo,
                  }))}
                />
              </Campo>
            </>
          ) : (
            <>
              <p className="text-sm text-[#5d738c]">
                Função atual:{" "}
                {
                  participationFunctionLabels[
                    participacao.participationFunction
                  ]
                }
                .
              </p>
              <div
                role="group"
                aria-label="Tipo de destino"
                className="flex flex-wrap gap-2"
              >
                {(
                  [
                    { id: "classroom", rotulo: "Turma" },
                    { id: "team", rotulo: "Equipe" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={tipo === item.id}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-sm font-semibold",
                      tipo === item.id
                        ? "border-brand bg-[#eaf3fc] text-brand-dark"
                        : "border-[#e2e9f1] bg-white text-[#526780]",
                    )}
                    onClick={() => escolherTipo(item.id)}
                  >
                    {item.rotulo}
                  </button>
                ))}
              </div>
              <Campo
                rotulo={tipo === "classroom" ? "Nova turma" : "Nova equipe"}
              >
                <Seletor
                  valor={destinoId}
                  aoMudar={setDestinoId}
                  opcoes={[{ valor: "", rotulo: "Selecione…" }, ...opcoes]}
                  placeholder="Selecione…"
                />
              </Campo>
            </>
          )}
          {viraCoordenador && coordenador ? (
            <PainelSubstituicao
              nome={coordenador.fullName}
              destino={
                destino?.kind === "classroom"
                  ? `da turma ${destinoNome}`
                  : `da equipe ${destinoNome}`
              }
              remover={remover}
              funcao={novaFuncao}
              aoRemover={setRemover}
              aoFuncao={setNovaFuncao}
            />
          ) : null}
          {erro ? <Alerta>{erro}</Alerta> : null}
        </div>
        <Rodape enviando={enviando} aoFechar={aoFechar}>
          <Button
            type="submit"
            className="w-full"
            loading={enviando}
            disabled={!pronto}
          >
            {viraCoordenador ? "Confirmar substituição" : "Salvar"}
          </Button>
        </Rodape>
      </form>
    </DialogoEdicao>
  );
}

export function ModalSituacaoParticipacao({
  dados,
  participacaoId,
  ativar,
  aoFechar,
  aoConfirmar,
}: {
  dados: DistributionSnapshot;
  participacaoId: string;
  ativar: boolean;
  aoFechar: () => void;
  aoConfirmar: (corpo: ParticipationActivationInput) => Promise<void>;
}) {
  const encontrada = localizar(dados, participacaoId);
  const [remover, setRemover] = useState(false);
  const [novaFuncao, setNovaFuncao] =
    useState<ParticipationFunction>("VOLUNTEER");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const envio = useRef(false);
  if (!encontrada) return null;
  const { pessoa, participacao } = encontrada;
  const coordenador = coordenadorAtivoNoDestino(
    dados.people,
    participacao.destination,
  );
  const precisaSubstituir =
    ativar &&
    participacao.participationFunction === "COORDINATOR" &&
    coordenador != null &&
    coordenador.volunteerId !== pessoa.volunteerId;
  const destinoInativo = ativar && !participacao.destination.active;
  const pronto = !destinoInativo;

  async function confirmar() {
    if (envio.current || !pronto) return;
    envio.current = true;
    setEnviando(true);
    setErro("");
    try {
      await aoConfirmar({
        active: ativar,
        ...(precisaSubstituir && coordenador
          ? {
              replacement: {
                participationId: coordenador.participationId,
                participationFunction: remover ? null : novaFuncao,
              },
            }
          : {}),
      });
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      envio.current = false;
      setEnviando(false);
    }
  }

  return (
    <DialogoEdicao
      identificacao={ativar ? "REATIVAR" : "REMOVER"}
      titulo={ativar ? "Reativar participação" : "Remover participação"}
      descricao={
        ativar
          ? `${pessoa.fullName} volta a participar ${fraseDestino(participacao)}.`
          : `A participação de ${pessoa.fullName} ${fraseDestino(participacao)} será inativada. O histórico permanece e pode ser reativado.`
      }
      aoFechar={aoFechar}
      enviando={enviando}
    >
      <div className="grid gap-4 px-5 py-4">
        {destinoInativo ? (
          <Alerta>
            Este destino está inativo e não recebe novas participações.
          </Alerta>
        ) : null}
        {precisaSubstituir && coordenador ? (
          <PainelSubstituicao
            nome={coordenador.fullName}
            destino={fraseDestino(participacao)}
            remover={remover}
            funcao={novaFuncao}
            aoRemover={setRemover}
            aoFuncao={setNovaFuncao}
          />
        ) : null}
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
            variant={ativar ? "default" : "danger"}
            className="w-full"
            loading={enviando}
            disabled={!pronto}
            onClick={() => void confirmar()}
          >
            {precisaSubstituir
              ? "Confirmar substituição"
              : ativar
                ? "Reativar"
                : "Remover"}
          </Button>
        </footer>
      </div>
    </DialogoEdicao>
  );
}

export function ModalVerParticipacoes({
  pessoa,
  aoFechar,
}: {
  pessoa: DistributionPerson;
  aoFechar: () => void;
}) {
  return (
    <DialogoEdicao
      identificacao="PARTICIPAÇÕES"
      titulo={pessoa.fullName}
      descricao="Participações desta pessoa nesta edição, inclusive as que foram removidas."
      aoFechar={aoFechar}
      enviando={false}
    >
      <div className="grid gap-3 px-5 py-4">
        {pessoa.participations.length === 0 ? (
          <p className="text-sm text-[#6d8298]">Sem atribuição nesta edição.</p>
        ) : (
          <ul className="grid gap-2">
            {pessoa.participations.map((participacao) => (
              <li
                key={participacao.id}
                className="rounded-2xl border border-[#e2e9f1] bg-white px-3 py-2"
              >
                <p className="text-sm font-semibold text-[#243b56]">
                  {participacao.destination.name}
                </p>
                <p className="mt-1 text-sm text-[#6d8298]">
                  {participacao.destination.kind === "classroom"
                    ? "Turma"
                    : "Equipe"}{" "}
                  ·{" "}
                  {
                    participationFunctionLabels[
                      participacao.participationFunction
                    ]
                  }{" "}
                  · {participacao.active ? "Ativa" : "Removida"}
                </p>
              </li>
            ))}
          </ul>
        )}
        <footer className="flex justify-end">
          <Button type="button" variant="outline" onClick={aoFechar}>
            Fechar
          </Button>
        </footer>
      </div>
    </DialogoEdicao>
  );
}
