import { useState } from "react";
import { operationalDayForModules, operationalEditionDays } from "@colonia/shared";
import { Button } from "@/components/ui/button";
import { Entrada } from "@/components/ui/Entrada";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { Seletor } from "@/components/ui/Seletor";
import { EstadoConsulta } from "@/components/ui/EstadoConsulta";
import { Vazio } from "@/components/ui/Vazio";
import { useRecurso } from "@/hooks/useRecurso";
import { formatarDataBrasileira } from "@/lib/datas";
import { enviarFormulario } from "@/lib/formulario";
import { permite } from "@/lib/permissoes";
import { obterCozinha, salvarCardapio } from "./cozinha.api";
import type { PropriedadesPagina } from "@/types/pagina";

export function Cozinha({ edicao, dia, definirDia }: PropriedadesPagina) {
  const diasOperacionais = operationalEditionDays(edicao.operatingDays);
  const diaOperacional = operationalDayForModules(edicao.operatingDays, dia);
  const cozinha = useRecurso(() => diaOperacional ? obterCozinha(edicao.id, diaOperacional) : Promise.resolve(null), [edicao.id, diaOperacional]);
  const [cardapio, setCardapio] = useState({ breakfast: "", lunch: "", afternoonSnack: "" });
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);
  const dados = cozinha.dados;
  return <div className="grid gap-4">
    {diasOperacionais.length ? (
      <Campo rotulo="Dia da colônia">
        <Seletor valor={diaOperacional} aoMudar={definirDia} rotuloAcessivel="Dia da colônia" opcoes={diasOperacionais.map((item) => ({ valor: item, rotulo: formatarDataBrasileira(item) }))} />
      </Campo>
    ) : <Vazio>Não há sábados ou domingos cadastrados para o controle da cozinha.</Vazio>}
    {diaOperacional ? <EstadoConsulta erro={cozinha.erro} carregando={cozinha.carregando} rotulo="Carregando a cozinha…">{dados && <>
      <section className="grid gap-3 sm:grid-cols-2">
        <article className="rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]"><p className="text-sm">Crianças presentes</p><strong className="text-3xl text-[#344b65]">{String(dados.headcount?.childrenPresent)}</strong>{dados.headcount?.childrenPartial && <p className="text-sm">Parcial: há chamada incompleta.</p>}</article>
        <article className="rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]"><p className="text-sm">Equipe presente</p><strong className="text-3xl text-[#344b65]">{String(dados.headcount?.staffPresent)}</strong>{dados.headcount?.staffPartial && <p className="text-sm">Parcial: há pessoa sem marcação.</p>}</article>
        <article className="rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]"><p className="text-sm">Visitantes</p><strong className="break-words text-2xl text-[#344b65]">{dados.headcount?.visitors ?? "Não informado"}</strong></article>
        <article className="rounded-[20px] bg-brand p-4 text-white"><p className="text-sm">Total para preparo</p><strong className="text-2xl">{dados.headcount?.consolidated ?? "Incompleto"}</strong></article>
      </section>
      <section className="rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]"><h2 className="font-bold tracking-[-0.45px] text-[#344b65]">Cardápio</h2>{dados.menu ? <ul><li>Café da manhã: {dados.menu.breakfast}</li><li>Almoço: {dados.menu.lunch}</li><li>Café da tarde: {dados.menu.afternoonSnack}</li></ul> : <Vazio>Cardápio ainda não cadastrado.</Vazio>}</section>
      <section><h2 className="font-bold tracking-[-0.45px] text-[#344b65]">Restrições de quem está presente</h2><p className="text-sm">A soma dos grupos não é o número de crianças. Crianças distintas com restrição: {dados.distinctChildrenWithRestrictions}.</p><ul className="mt-2 flex flex-wrap gap-2">{dados.restrictionSummary?.map((item) => <li key={item.label} className="rounded-full bg-secondary px-3 py-1">{item.label}: {item.children}</li>)}</ul></section>
      {dados.classrooms?.map((turma) => <section key={turma.name}><h3 className="mb-2 font-bold text-[#344b65]">{turma.name}</h3><div className="grid gap-3 md:grid-cols-2">{turma.cards.map((cartao) => <article key={cartao.name} className="rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]"><h4 className="font-bold">{cartao.name}</h4><p className="text-sm">{turma.name}</p><ul>{cartao.restrictions.map((restricao) => <li key={restricao.label}>{restricao.label}{restricao.notes ? ` — ${restricao.notes}` : ""}</li>)}</ul></article>)}</div></section>)}
      {!dados.classrooms?.length && <Vazio>Nenhuma criança presente com restrição alimentar neste dia.</Vazio>}
    </>}</EstadoConsulta> : null}
    {permite(edicao, "menu:write") && !edicao.readOnly && diaOperacional && <form className="grid gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]" onSubmit={(evento) => enviarFormulario(evento, () => salvarCardapio(edicao.id, diaOperacional, cardapio), setErro, setAviso, "Cardápio salvo.", setEnviando)}>
      <h2 className="font-bold tracking-[-0.45px] text-[#344b65]">Cadastrar cardápio</h2>
      <Campo rotulo="Café da manhã"><Entrada value={cardapio.breakfast} onChange={(evento) => setCardapio({ ...cardapio, breakfast: evento.target.value })} /></Campo>
      <Campo rotulo="Almoço"><Entrada value={cardapio.lunch} onChange={(evento) => setCardapio({ ...cardapio, lunch: evento.target.value })} /></Campo>
      <Campo rotulo="Café da tarde"><Entrada value={cardapio.afternoonSnack} onChange={(evento) => setCardapio({ ...cardapio, afternoonSnack: evento.target.value })} /></Campo>
      <Button type="submit" loading={enviando}>Salvar cardápio</Button>
    </form>}
    {erro && <Alerta>{erro}</Alerta>}{aviso && <Aviso>{aviso}</Aviso>}
  </div>;
}
