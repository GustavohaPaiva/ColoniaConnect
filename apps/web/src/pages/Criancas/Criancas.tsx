import { useEffect, useRef, useState } from "react";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { EstadoConsulta } from "@/components/ui/EstadoConsulta";
import { Vazio } from "@/components/ui/Vazio";
import { Button } from "@/components/ui/button";
import { mensagemDeErro } from "@/lib/erros";
import { permite } from "@/lib/permissoes";
import { cn } from "@/lib/utils";
import type { PropriedadesPagina } from "@/types/pagina";
import { confirmarMatricula } from "./criancas.api";
import { CartaoApresentacao } from "./components/CartaoApresentacao";
import { CartaoCrianca } from "./components/CartaoCrianca";
import { FichaCrianca } from "./components/FichaCrianca";
import { FiltrosCriancas } from "./components/FiltrosCriancas";
import { ModalNovaCrianca } from "./components/ModalNovaCrianca";
import { useCriancas } from "./hooks/useCriancas";

export function Criancas({ edicao, edicoes = [], aoEscolherEdicao }: PropriedadesPagina) {
  return <TelaCriancas key={edicao.id} edicao={edicao} edicoes={edicoes} aoEscolherEdicao={aoEscolherEdicao} />;
}

function TelaCriancas({ edicao, edicoes = [], aoEscolherEdicao }: Pick<PropriedadesPagina, "edicao" | "edicoes" | "aoEscolherEdicao">) {
  const tela = useCriancas(edicao);
  const botaoNova = useRef<HTMLButtonElement>(null);
  const [confirmandoId, setConfirmandoId] = useState("");
  const [erroConfirmacao, setErroConfirmacao] = useState("");
  const confirmacaoEmCurso = useRef(false);
  const fichaAnterior = useRef(tela.selecionada);
  const podeCadastrar = permite(edicao, "children:create") && !edicao.readOnly;
  const podeEditarFicha = permite(edicao, "children:edit") && !edicao.readOnly;
  const podeExcluirFicha = permite(edicao, "children:delete") && !edicao.readOnly;
  const podeConfirmarFicha = permite(edicao, "enrollments:manage") && !edicao.readOnly;
  const podeRegistrarOcorrencia = permite(edicao, "occurrences:write") && !edicao.readOnly;
  const podeLerOcorrencias = permite(edicao, "occurrences:read");

  useEffect(() => {
    const anterior = fichaAnterior.current;
    if (anterior && !tela.selecionada) {
      window.setTimeout(() => document.querySelector<HTMLElement>(`a[data-crianca="${anterior}"]`)?.focus(), 0);
    }
    fichaAnterior.current = tela.selecionada;
  }, [tela.selecionada]);

  async function confirmar(criancaId: string) {
    if (confirmacaoEmCurso.current) return;
    confirmacaoEmCurso.current = true;
    setConfirmandoId(criancaId);
    setErroConfirmacao("");
    try {
      await confirmarMatricula(edicao.id, criancaId);
      tela.definirAviso("Matrícula confirmada.");
      tela.recarregar();
    } catch (motivo) {
      tela.definirAviso("");
      setErroConfirmacao(mensagemDeErro(motivo));
    } finally {
      confirmacaoEmCurso.current = false;
      setConfirmandoId("");
    }
  }

  function fecharModal() {
    tela.fecharModal();
    botaoNova.current?.focus();
  }

  if (tela.selecionada) {
    return (
      <FichaCrianca
        edicao={edicao}
        detalhe={tela.detalhe.dados}
        carregando={tela.detalhe.carregando}
        erro={tela.detalhe.erro}
        podeEditar={podeEditarFicha}
        podeExcluir={podeExcluirFicha}
        podeConfirmar={podeConfirmarFicha}
        podeRegistrar={podeRegistrarOcorrencia}
        podeLerOcorrencias={podeLerOcorrencias}
        aoVoltar={tela.fecharFicha}
        aoAtualizar={() => {
          tela.detalhe.recarregar();
          tela.recarregar();
        }}
        aoExcluir={(nome) => {
          tela.definirAviso(`${nome} foi excluída do sistema.`);
          tela.fecharFicha();
          tela.recarregar();
        }}
      />
    );
  }

  return (
    <div className="grid gap-4">
      <CartaoApresentacao
        total={tela.total}
        totalGeral={tela.totalGeral}
        consultaRestrita={tela.consultaRestrita}
        carregando={tela.carregando}
        turma={!tela.coordenacao}
        podeCadastrar={podeCadastrar}
        aoCadastrar={tela.abrirModal}
        botaoRef={botaoNova}
      />
      {!tela.coordenacao ? <Aviso>Você vê apenas as crianças da sua turma. O cadastro de novas matrículas fica com a coordenação geral.</Aviso> : null}
      <FiltrosCriancas
        edicao={edicao}
        edicoes={edicoes}
        aoEscolherEdicao={aoEscolherEdicao}
        coordenacao={tela.coordenacao}
        busca={tela.busca}
        aoBuscar={tela.definirBusca}
        filtros={tela.filtros}
        aoFiltrar={tela.definirFiltro}
        turmas={tela.turmas}
        aoLimpar={tela.limparFiltros}
        filtrosAtivos={tela.filtrosAtivos}
      />
      {tela.aviso ? <Aviso>{tela.aviso}</Aviso> : null}
      {erroConfirmacao ? <Alerta>{erroConfirmacao}</Alerta> : null}
      <EstadoConsulta erro={tela.erro} carregando={tela.carregando && tela.itens.length === 0} rotulo="Carregando crianças…">
        {tela.itens.length ? (
          <ul className={cn("grid items-stretch gap-3 md:grid-cols-2 xl:grid-cols-3", tela.carregando && "opacity-60")} aria-busy={tela.carregando}>
            {tela.itens.map((crianca) => (
              <li key={crianca.childId}>
                <CartaoCrianca
                  crianca={crianca}
                  edicaoId={edicao.id}
                  aoAbrir={tela.abrirFicha}
                  aoConfirmar={podeCadastrar && crianca.status === "WAITLISTED" ? () => confirmar(crianca.childId) : undefined}
                  confirmando={confirmandoId === crianca.childId}
                  desabilitado={Boolean(confirmandoId)}
                />
              </li>
            ))}
          </ul>
        ) : <Vazio>{tela.filtrosAtivos ? "Nenhuma criança encontrada com esses filtros." : tela.coordenacao ? "Nenhuma criança cadastrada." : "Nenhuma criança na sua turma."}</Vazio>}
      </EstadoConsulta>
      {tela.total > 0 ? (
        <nav className="flex flex-wrap items-center justify-between gap-3" aria-label="Paginação das crianças">
          <p className="text-sm text-muted-foreground">Mostrando {tela.inicio}–{tela.fim} de {tela.total}</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={!tela.temAnterior || tela.carregando} onClick={tela.aoAnterior}>Anterior</Button>
            <Button type="button" variant="outline" disabled={!tela.temProxima || tela.carregando} onClick={tela.aoProxima}>Próxima</Button>
          </div>
        </nav>
      ) : null}
      {tela.modalAberto && podeCadastrar ? (
        <ModalNovaCrianca
          edicao={edicao}
          turmas={tela.turmas}
          turmasProntas={tela.turmasProntas}
          aoFechar={fecharModal}
          aoAtualizar={tela.recarregar}
          aoConcluir={(complemento) => {
            tela.recarregar();
            tela.definirAviso(complemento
              ? `Matrícula registrada. A criança fica aguardando confirmação. ${complemento}`
              : "Matrícula registrada. A criança fica aguardando confirmação.");
            fecharModal();
          }}
        />
      ) : null}
    </div>
  );
}
