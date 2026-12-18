import { useEffect, useRef, useState } from "react";
import { Aviso } from "@/components/ui/Aviso";
import { EstadoConsulta } from "@/components/ui/EstadoConsulta";
import { Vazio } from "@/components/ui/Vazio";
import { cn } from "@/lib/utils";
import type { PropriedadesPagina } from "@/types/pagina";
import { gradeCartoes } from "./edicoes.apresentacao";
import { CartaoApresentacao } from "./components/CartaoApresentacao";
import { CartaoEdicao } from "./components/CartaoEdicao";
import { DetalheEdicao } from "./components/DetalheEdicao";
import { ModalExcluirEdicao } from "./components/ModalExcluirEdicao";
import { ModalNovaEdicao } from "./components/ModalNovaEdicao";
import type { EdicaoResumo } from "./edicoes.types";
import { useEdicoes } from "./hooks/useEdicoes";

type PropriedadesEdicoes = Omit<PropriedadesPagina, "edicao"> & {
  edicao: PropriedadesPagina["edicao"] | null;
  coordenacaoGeral?: boolean;
};

export function Edicoes({ edicao, edicoes = [], coordenacaoGeral = false, aoEscolherEdicao, aoAtualizarSessao, aoAvisar }: PropriedadesEdicoes) {
  return <TelaEdicoes key={edicao?.id ?? "sem-edicao"} edicao={edicao} edicoes={edicoes} coordenacaoGeral={coordenacaoGeral} aoEscolherEdicao={aoEscolherEdicao} aoAtualizarSessao={aoAtualizarSessao} aoAvisar={aoAvisar} />;
}

function TelaEdicoes({ edicao, edicoes = [], coordenacaoGeral = false, aoEscolherEdicao, aoAtualizarSessao, aoAvisar }: Pick<PropriedadesEdicoes, "edicao" | "edicoes" | "coordenacaoGeral" | "aoEscolherEdicao" | "aoAtualizarSessao" | "aoAvisar">) {
  const idsNaSessao = new Set(edicoes.map((item) => item.id));
  const tela = useEdicoes(edicao, coordenacaoGeral);
  const botaoNovo = useRef<HTMLButtonElement>(null);
  const fichaAnterior = useRef(tela.edicaoFichaId);
  const [sessaoPendente, setSessaoPendente] = useState(false);
  const [exclusao, setExclusao] = useState<Pick<EdicaoResumo, "id" | "name" | "year"> | null>(null);

  useEffect(() => {
    const anterior = fichaAnterior.current;
    if (anterior && !tela.edicaoFichaId) {
      window.setTimeout(() => document.querySelector<HTMLElement>(`a[data-edicao="${anterior}"]`)?.focus(), 0);
    }
    fichaAnterior.current = tela.edicaoFichaId;
  }, [tela.edicaoFichaId]);

  async function atualizarSessao() {
    if (!aoAtualizarSessao) return;
    setSessaoPendente(true);
    try {
      await aoAtualizarSessao();
    } finally {
      setSessaoPendente(false);
    }
  }

  function fecharModal() {
    tela.fecharModal();
    botaoNovo.current?.focus();
  }

  if (!tela.coordenacao) {
    return <Aviso>O controle de edições fica com a coordenação geral.</Aviso>;
  }

  const modalExclusao = exclusao ? (
    <ModalExcluirEdicao
      edicaoId={exclusao.id}
      nome={exclusao.name}
      ano={exclusao.year}
      aoFechar={() => setExclusao(null)}
      aoConcluir={async () => {
        const removida = exclusao.id;
        setExclusao(null);
        if (tela.edicaoFichaId === removida) tela.fecharFicha();
        tela.definirAviso("Edição excluída.");
        await atualizarSessao();
        tela.recarregar();
      }}
    />
  ) : null;

  if (tela.edicaoFichaId) {
    return (
      <>
        <DetalheEdicao
          edicao={edicao}
          edicoes={edicoes}
          edicaoFichaId={tela.edicaoFichaId}
          podeUsar={idsNaSessao.has(tela.edicaoFichaId)}
          aoAvisar={aoAvisar}
          aoVoltar={tela.fecharFicha}
          aoUsar={(id) => aoEscolherEdicao?.(id)}
          aoAtualizarSessao={atualizarSessao}
          aoAtualizarLista={tela.recarregar}
          aoExcluir={setExclusao}
        />
        {modalExclusao}
      </>
    );
  }

  return (
    <div className="grid gap-4">
      <CartaoApresentacao
        total={tela.itens.length}
        carregando={tela.carregando || sessaoPendente}
        podeCriar={tela.podeCriar}
        aoCriar={tela.abrirModal}
        botaoRef={botaoNovo}
      />
      {tela.aviso ? <Aviso>{tela.aviso}</Aviso> : null}
      <EstadoConsulta erro={tela.erro} carregando={tela.carregando && tela.itens.length === 0} rotulo="Carregando edições…">
        {tela.itens.length ? (
          <ul className={cn(gradeCartoes, tela.carregando && "opacity-60")} aria-busy={tela.carregando}>
            {tela.itens.map((item) => (
              <li key={item.id}>
                <CartaoEdicao
                  edicao={item}
                  edicaoEmUsoId={edicao?.id ?? ""}
                  podeUsar={idsNaSessao.has(item.id)}
                  podeExcluir={tela.podeExcluir}
                  aoAbrir={tela.abrirFicha}
                  aoUsar={(id) => {
                    aoEscolherEdicao?.(id);
                    tela.definirAviso("Edição em uso atualizada nesta sessão.");
                  }}
                  aoExcluir={setExclusao}
                />
              </li>
            ))}
          </ul>
        ) : <Vazio>Nenhuma edição cadastrada.</Vazio>}
      </EstadoConsulta>
      {tela.modalAberto ? (
        <ModalNovaEdicao
          aoFechar={fecharModal}
          aoConcluir={async (id) => {
            fecharModal();
            tela.definirAviso("Edição criada em preparação.");
            await atualizarSessao();
            tela.recarregar();
            tela.abrirFicha(id);
          }}
        />
      ) : null}
      {modalExclusao}
    </div>
  );
}
