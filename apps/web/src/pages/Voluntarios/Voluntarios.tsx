import { useEffect, useRef } from "react";
import { Aviso } from "@/components/ui/Aviso";
import { EstadoConsulta } from "@/components/ui/EstadoConsulta";
import { Vazio } from "@/components/ui/Vazio";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { PropriedadesPagina } from "@/types/pagina";
import { gradeCartoes } from "./voluntarios.apresentacao";
import { CartaoApresentacao } from "./components/CartaoApresentacao";
import { ContasAcesso } from "./components/ContasAcesso";
import { CartaoVoluntario } from "./components/CartaoVoluntario";
import { FichaVoluntario } from "./components/FichaVoluntario";
import { FiltrosVoluntarios } from "./components/FiltrosVoluntarios";
import { ModalNovoVoluntario } from "./components/ModalNovoVoluntario";
import { useVoluntarios } from "./hooks/useVoluntarios";

export function Voluntarios({ edicao, edicoes = [], aoEscolherEdicao, coordenacaoGeral = false }: PropriedadesPagina) {
  return <TelaVoluntarios key={edicao.id} edicao={edicao} edicoes={edicoes} aoEscolherEdicao={aoEscolherEdicao} coordenacaoGeral={coordenacaoGeral} />;
}

function TelaVoluntarios({ edicao, edicoes = [], aoEscolherEdicao, coordenacaoGeral = false }: Pick<PropriedadesPagina, "edicao" | "edicoes" | "aoEscolherEdicao" | "coordenacaoGeral">) {
  const tela = useVoluntarios(edicao);
  const botaoNovo = useRef<HTMLButtonElement>(null);
  const fichaAnterior = useRef(tela.selecionado);

  useEffect(() => {
    const anterior = fichaAnterior.current;
    if (anterior && !tela.selecionado) {
      window.setTimeout(() => document.querySelector<HTMLElement>(`a[data-voluntario="${anterior}"]`)?.focus(), 0);
    }
    fichaAnterior.current = tela.selecionado;
  }, [tela.selecionado]);

  function fecharModal() {
    tela.fecharModal();
    botaoNovo.current?.focus();
  }

  if (!tela.coordenacao) return <Aviso>O cadastro de voluntários fica com a coordenação geral.</Aviso>;

  if (tela.selecionado) {
    return (
      <FichaVoluntario
        edicao={edicao}
        detalhe={tela.detalhe.dados}
        carregando={tela.detalhe.carregando}
        erro={tela.detalhe.erro}
        coordenacaoGeral={Boolean(coordenacaoGeral)}
        aoVoltar={tela.fecharFicha}
        aoExcluir={(nome) => {
          tela.definirAviso(`${nome} foi excluído do sistema.`);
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
        podeCadastrar
        aoCadastrar={tela.abrirModal}
        botaoRef={botaoNovo}
      />
      <FiltrosVoluntarios
        edicao={edicao}
        edicoes={edicoes}
        aoEscolherEdicao={aoEscolherEdicao}
        busca={tela.busca}
        aoBuscar={tela.definirBusca}
        filtros={tela.filtros}
        aoFiltrar={tela.definirFiltro}
        equipes={tela.equipes}
        aoLimpar={tela.limparFiltros}
        filtrosAtivos={tela.filtrosAtivos}
      />
      {tela.aviso ? <Aviso>{tela.aviso}</Aviso> : null}
      <EstadoConsulta erro={tela.erro} carregando={tela.carregando && tela.itens.length === 0} rotulo="Carregando voluntários…">
        {tela.itens.length ? (
          <ul className={cn(gradeCartoes, tela.carregando && "opacity-60")} aria-busy={tela.carregando}>
            {tela.itens.map((voluntario) => <li key={voluntario.volunteerId}><CartaoVoluntario voluntario={voluntario} edicaoId={edicao.id} aoAbrir={tela.abrirFicha} /></li>)}
          </ul>
        ) : <Vazio>{tela.filtrosAtivos ? "Nenhum voluntário encontrado com esses filtros." : "Nenhum voluntário cadastrado."}</Vazio>}
      </EstadoConsulta>
      {tela.total > 0 ? (
        <nav className="flex flex-wrap items-center justify-between gap-3" aria-label="Paginação dos voluntários">
          <p className="text-sm text-muted-foreground">Mostrando {tela.inicio}–{tela.fim} de {tela.total}</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={!tela.temAnterior || tela.carregando} onClick={tela.aoAnterior}>Anterior</Button>
            <Button type="button" variant="outline" disabled={!tela.temProxima || tela.carregando} onClick={tela.aoProxima}>Próxima</Button>
          </div>
        </nav>
      ) : null}
      <ContasAcesso somenteLeitura={edicao.readOnly} />
      {tela.modalAberto ? (
        <ModalNovoVoluntario
          aoFechar={fecharModal}
          aoConcluir={() => {
            tela.recarregar();
            tela.definirAviso("Voluntário cadastrado. A pessoa ainda não está vinculada a uma edição.");
            fecharModal();
          }}
          aoUsarExistente={(id) => {
            tela.abrirFicha(id);
            fecharModal();
          }}
        />
      ) : null}
    </div>
  );
}
