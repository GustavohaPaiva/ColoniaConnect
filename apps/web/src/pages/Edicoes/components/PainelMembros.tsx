import { useEffect, useMemo, useState } from "react";
import {
  participationFunctionLabels,
  participationFunctions,
  type ParticipationFunction,
} from "@colonia/shared";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { Carregando } from "@/components/ui/Carregando";
import { Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { Vazio } from "@/components/ui/Vazio";
import { Button } from "@/components/ui/button";
import { useRecurso } from "@/hooks/useRecurso";
import { mensagemDeErro } from "@/lib/erros";
import { cn } from "@/lib/utils";
import { ErroApi } from "@/services/api";
import { obterDistribuicao, obterMembrosDestino, salvarMembrosDestino } from "../distribuicao.api";
import {
  coordenadorDoRascunho,
  filtrarPessoasMembros,
  rascunhoDosMembros,
  rascunhoMudou,
  resumoDoRascunho,
  type FiltroMembros,
} from "../membros.apresentacao";
import { DialogoEdicao } from "./ModalOrganizacao";

const funcoesSemCoordenacao = participationFunctions.filter((funcao) => funcao !== "COORDINATOR");

export function PainelMembros({
  edicaoId,
  kind,
  destinationId,
  aoFechar,
  aoSalvar,
}: {
  edicaoId: string;
  kind: "classroom" | "team";
  destinationId: string;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const destino = useRecurso(() => obterMembrosDestino(edicaoId, kind, destinationId), [edicaoId, kind, destinationId]);
  const distribuicao = useRecurso(() => obterDistribuicao(edicaoId), [edicaoId]);
  const [rascunho, setRascunho] = useState<Map<string, ParticipationFunction> | null>(null);
  const [inicial, setInicial] = useState<Map<string, ParticipationFunction> | null>(null);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroMembros>("todos");
  const [revisao, setRevisao] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const [confirmarSalvar, setConfirmarSalvar] = useState(false);
  const [substituirRemovendo, setSubstituirRemovendo] = useState(false);
  const [funcaoSubstituida, setFuncaoSubstituida] = useState<ParticipationFunction>("VOLUNTEER");

  const dadosDestino = destino.dados;
  const pessoas = distribuicao.dados?.people ?? [];
  useEffect(() => {
    if (!dadosDestino || rascunho !== null) return;
    const mapa = rascunhoDosMembros(dadosDestino.members);
    setRascunho(mapa);
    setInicial(new Map(mapa));
    setRevisao(dadosDestino.revision);
  }, [dadosDestino, rascunho]);

  const selecionados = rascunho ?? new Map<string, ParticipationFunction>();
  const base = inicial ?? new Map<string, ParticipationFunction>();
  const pendente = rascunhoMudou(selecionados, base);
  const visiveis = useMemo(
    () => filtrarPessoasMembros(pessoas, busca, filtro, selecionados),
    [pessoas, busca, filtro, selecionados],
  );
  const resumo = resumoDoRascunho(pessoas, base, selecionados);
  const coordenadorAtual = dadosDestino?.coordinator ?? null;
  const coordenadorNovo = coordenadorDoRascunho(pessoas, selecionados);
  const trocaCoordenador = Boolean(
    coordenadorAtual && coordenadorNovo && coordenadorAtual.volunteerId !== coordenadorNovo.volunteerId,
  );

  function pedirFechar() {
    if (enviando) return;
    if (pendente) {
      setConfirmarSaida(true);
      return;
    }
    aoFechar();
  }

  function alternar(volunteerId: string, marcado: boolean) {
    setRascunho((atual) => {
      const proximo = new Map(atual ?? []);
      if (marcado) proximo.set(volunteerId, proximo.get(volunteerId) ?? base.get(volunteerId) ?? "VOLUNTEER");
      else proximo.delete(volunteerId);
      return proximo;
    });
    setConfirmarSalvar(false);
  }

  function alterarFuncao(volunteerId: string, funcao: ParticipationFunction) {
    setRascunho((atual) => {
      const proximo = new Map(atual ?? []);
      if (funcao === "COORDINATOR") {
        for (const [id, atualFuncao] of proximo) {
          if (id !== volunteerId && atualFuncao === "COORDINATOR") proximo.set(id, "VOLUNTEER");
        }
      }
      proximo.set(volunteerId, funcao);
      return proximo;
    });
    setConfirmarSalvar(false);
  }

  async function salvar() {
    if (!dadosDestino) return;
    if (trocaCoordenador && !confirmarSalvar) {
      setConfirmarSalvar(true);
      if (coordenadorAtual && selecionados.has(coordenadorAtual.volunteerId)) {
        setSubstituirRemovendo(false);
        setFuncaoSubstituida(selecionados.get(coordenadorAtual.volunteerId) === "COORDINATOR" ? "VOLUNTEER" : selecionados.get(coordenadorAtual.volunteerId) ?? "VOLUNTEER");
      } else {
        setSubstituirRemovendo(true);
      }
      return;
    }
    setEnviando(true);
    setErro("");
    try {
      const members = [...selecionados.entries()].map(([volunteerId, participationFunction]) => ({
        volunteerId,
        participationFunction,
      }));
      const replacement = trocaCoordenador && coordenadorAtual
        ? {
            participationId: coordenadorAtual.participationId,
            participationFunction: substituirRemovendo ? null : funcaoSubstituida,
          }
        : undefined;
      if (replacement && !replacement.participationId) {
        throw new Error("Não foi possível identificar a coordenação atual.");
      }
      if (replacement && !substituirRemovendo) {
        const atual = members.find((item) => item.volunteerId === coordenadorAtual?.volunteerId);
        if (atual) atual.participationFunction = funcaoSubstituida;
        else members.push({ volunteerId: coordenadorAtual!.volunteerId, participationFunction: funcaoSubstituida });
      }
      if (replacement && substituirRemovendo && coordenadorAtual) {
        const indice = members.findIndex((item) => item.volunteerId === coordenadorAtual.volunteerId);
        if (indice >= 0) members.splice(indice, 1);
      }
      await salvarMembrosDestino(edicaoId, kind, destinationId, {
        members,
        expectedRevision: revisao,
        ...(replacement ? { replacement } : {}),
      });
      aoSalvar();
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
      if (motivo instanceof ErroApi && motivo.status === 409 && /outra pessoa/.test(motivo.message)) {
        setRascunho(null);
        setInicial(null);
        setConfirmarSalvar(false);
        destino.recarregar();
        distribuicao.recarregar();
      }
    } finally {
      setEnviando(false);
    }
  }

  const carregando = (!dadosDestino && destino.carregando) || (!distribuicao.dados && distribuicao.carregando);
  const falha = destino.erro || distribuicao.erro;

  return (
    <DialogoEdicao
      titulo={dadosDestino?.name ?? "Gerenciar membros"}
      descricao="Marque as pessoas, escolha a função de cada uma e salve o conjunto de uma vez. A distribuição não cria conta nem permissão."
      identificacao="MEMBROS"
      aoFechar={pedirFechar}
      enviando={enviando}
      painelAmplo
    >
      <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
        {carregando ? <Carregando rotulo="Carregando membros…" /> : null}
        {falha ? <Alerta>{falha}</Alerta> : null}
        {erro ? <Alerta>{erro}</Alerta> : null}
        {dadosDestino && rascunho ? (
          <>
            <dl className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-2xl bg-white px-3 py-2">
                <dt className="text-[11px] font-semibold text-[#6d8298]">Coordenador atual</dt>
                <dd className="mt-1 text-sm font-bold text-[#243b56]">{coordenadorAtual?.fullName ?? "Sem coordenador"}</dd>
              </div>
              <div className="rounded-2xl bg-white px-3 py-2">
                <dt className="text-[11px] font-semibold text-[#6d8298]">Membros selecionados</dt>
                <dd className="mt-1 text-sm font-bold text-[#243b56]">{selecionados.size}</dd>
              </div>
              <div className="rounded-2xl bg-white px-3 py-2">
                <dt className="text-[11px] font-semibold text-[#6d8298]">Situação</dt>
                <dd className="mt-1 text-sm font-bold text-[#243b56]">{pendente ? "Alterações pendentes" : "Sem alterações"}</dd>
              </div>
            </dl>
            {pendente ? <Aviso>As alterações ficam em rascunho até salvar.</Aviso> : null}
            <Campo rotulo="Pesquisar voluntário">
              <Entrada value={busca} onChange={(evento) => setBusca(evento.target.value)} placeholder="Nome do voluntário" />
            </Campo>
            <div className="flex flex-wrap gap-2">
              {([
                ["todos", "Todos"],
                ["selecionados", "Selecionados"],
                ["nao-distribuidos", "Ainda não distribuídos"],
              ] as const).map(([id, rotulo]) => (
                <button
                  key={id}
                  type="button"
                  className={cn(
                    "min-h-11 rounded-full border px-3 text-sm font-semibold",
                    filtro === id ? "border-brand bg-brand text-white" : "border-[#d5e3f0] bg-white text-[#344b65]",
                  )}
                  onClick={() => setFiltro(id)}
                >
                  {rotulo}
                </button>
              ))}
            </div>
            {visiveis.length ? (
              <ul className="grid gap-2">
                {visiveis.map((pessoa) => {
                  const marcado = selecionados.has(pessoa.volunteerId);
                  const funcao = selecionados.get(pessoa.volunteerId) ?? "VOLUNTEER";
                  return (
                    <li key={pessoa.volunteerId} className="grid gap-2 rounded-2xl border border-[#e2e9f1] bg-white p-3 sm:grid-cols-[auto_1fr_12rem] sm:items-center">
                      <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-[#243b56]">
                        <input
                          type="checkbox"
                          className="size-5 accent-[#1f6feb]"
                          checked={marcado}
                          onChange={(evento) => alternar(pessoa.volunteerId, evento.target.checked)}
                        />
                        <span className="sm:hidden">{pessoa.fullName}</span>
                      </label>
                      <div className="min-w-0">
                        <p className="hidden text-sm font-bold text-[#243b56] sm:block">{pessoa.fullName}</p>
                        <p className="text-xs text-[#6d8298]">
                          {pessoa.participations.filter((item) => item.active).length
                            ? pessoa.participations.filter((item) => item.active).map((item) => item.destination.name).join(", ")
                            : "Ainda não distribuído"}
                        </p>
                      </div>
                      <Seletor
                        valor={funcao}
                        aoMudar={(valor) => {
                          const escolhida = participationFunctions.find((item) => item === valor);
                          if (escolhida) alterarFuncao(pessoa.volunteerId, escolhida);
                        }}
                        desabilitado={!marcado}
                        rotuloAcessivel={`Função de ${pessoa.fullName}`}
                        opcoes={participationFunctions.map((item) => ({ valor: item, rotulo: participationFunctionLabels[item] }))}
                      />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Vazio>Nenhum voluntário encontrado com essa pesquisa ou filtro.</Vazio>
            )}
            {confirmarSalvar ? (
              <div className="grid gap-3 rounded-2xl border border-[#f0dfc2] bg-[#fff8ef] p-3">
                <p className="text-sm font-semibold text-[#8a5a12]">
                  {resumo.inclusoes.length || resumo.alteracoes.length || resumo.remocoes.length
                    ? "Confira o resumo antes de salvar."
                    : "Nenhuma alteração para salvar."}
                </p>
                {resumo.inclusoes.length ? <p className="text-sm text-[#243b56]">Inclusões: {resumo.inclusoes.join("; ")}</p> : null}
                {resumo.alteracoes.length ? <p className="text-sm text-[#243b56]">Alterações: {resumo.alteracoes.join("; ")}</p> : null}
                {resumo.remocoes.length ? <p className="text-sm text-[#243b56]">Remoções: {resumo.remocoes.join("; ")}</p> : null}
                {trocaCoordenador && coordenadorAtual ? (
                  <fieldset className="grid gap-2">
                    <legend className="text-sm font-semibold text-[#8a5a12]">
                      {coordenadorAtual.fullName} será substituído na coordenação. Confirme o destino dessa pessoa.
                    </legend>
                    <label className="flex items-center gap-2 text-sm font-semibold text-[#243b56]">
                      <input type="radio" checked={!substituirRemovendo} onChange={() => setSubstituirRemovendo(false)} />
                      Manter com outra função
                    </label>
                    {substituirRemovendo ? null : (
                      <Seletor
                        valor={funcaoSubstituida}
                        aoMudar={(valor) => {
                          const escolhida = funcoesSemCoordenacao.find((item) => item === valor);
                          if (escolhida) setFuncaoSubstituida(escolhida);
                        }}
                        opcoes={funcoesSemCoordenacao.map((item) => ({ valor: item, rotulo: participationFunctionLabels[item] }))}
                        rotuloAcessivel="Nova função de quem será substituído"
                      />
                    )}
                    <label className="flex items-center gap-2 text-sm font-semibold text-[#243b56]">
                      <input type="radio" checked={substituirRemovendo} onChange={() => setSubstituirRemovendo(true)} />
                      Remover participação
                    </label>
                  </fieldset>
                ) : null}
              </div>
            ) : null}
            {confirmarSaida ? (
              <Alerta>Há alterações não salvas. Feche mesmo assim ou continue editando.</Alerta>
            ) : null}
          </>
        ) : null}
      </div>
      <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-[#d7e6f5] bg-white px-4 py-4 sm:flex-row sm:justify-end sm:px-5">
        {confirmarSaida ? (
          <>
            <Button type="button" variant="outline" onClick={() => setConfirmarSaida(false)}>Continuar editando</Button>
            <Button type="button" variant="danger" onClick={aoFechar}>Descartar alterações</Button>
          </>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={pedirFechar} disabled={enviando}>Cancelar</Button>
            <Button
              type="button"
              loading={enviando}
              disabled={!pendente && !confirmarSalvar}
              onClick={() => {
                if (!confirmarSalvar) {
                  setConfirmarSalvar(true);
                  if (trocaCoordenador && coordenadorAtual && selecionados.has(coordenadorAtual.volunteerId)) {
                    setSubstituirRemovendo(false);
                    const funcao = selecionados.get(coordenadorAtual.volunteerId);
                    setFuncaoSubstituida(funcao && funcao !== "COORDINATOR" ? funcao : "VOLUNTEER");
                  } else if (trocaCoordenador) {
                    setSubstituirRemovendo(true);
                  }
                  return;
                }
                void salvar();
              }}
            >
              {confirmarSalvar ? "Salvar alterações" : "Revisar e salvar"}
            </Button>
          </>
        )}
      </footer>
    </DialogoEdicao>
  );
}
