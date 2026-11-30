import { ArrowUpRight, CalendarDays, ClipboardList, ListTodo } from "lucide-react";
import { useRef, useState } from "react";
import { REFERENCE_EDITION_AGE_DATE, REFERENCE_EDITION_YEAR } from "@colonia/shared";
import { Button } from "@/components/ui/button";
import { AreaTexto } from "@/components/ui/Entrada";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { SeletorData } from "@/components/ui/SeletorData";
import { EstadoConsulta } from "@/components/ui/EstadoConsulta";
import { Vazio } from "@/components/ui/Vazio";
import { useRecurso } from "@/hooks/useRecurso";
import { mensagemDeErro } from "@/lib/erros";
import { enviarFormulario } from "@/lib/formulario";
import { ativarEdicao, atualizarReferencia, criarEstrutura, encerrarEdicao, obterResumo, preverEncerramento } from "./painel.api";
import type { PropriedadesPagina } from "@/types/pagina";

export function Painel({ edicao }: PropriedadesPagina) {
  const resumo = useRecurso(() => obterResumo(edicao.id), [edicao.id]);
  const [justificativa, setJustificativa] = useState("");
  const [pendencias, setPendencias] = useState<string[] | null>(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviandoReferencia, setEnviandoReferencia] = useState(false);
  const [enviandoEncerramento, setEnviandoEncerramento] = useState(false);
  const encerrando = useRef(false);
  const [referencia, setReferencia] = useState(edicao.ageReferenceDate);
  const [anoReferencia, mesReferencia, diaReferencia] = REFERENCE_EDITION_AGE_DATE.split("-");
  const referenciaDivergente = edicao.year === REFERENCE_EDITION_YEAR && edicao.ageReferenceDate !== REFERENCE_EDITION_AGE_DATE;
  return <div className="grid gap-4">
    {referenciaDivergente && <Alerta>A idade desta edição de {REFERENCE_EDITION_YEAR} deve usar {diaReferencia}/{mesReferencia}/{anoReferencia}.</Alerta>}
    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3 md:gap-[18px]">
      <article className="flex items-center gap-2.5 rounded-[19px] border border-[#e2e9f1] bg-white p-[19px] shadow-[0_2px_3px_#18324b05] [@media(width>=768px)_and_(width<1101px)]:px-3.5 [@media(width>=768px)_and_(width<1101px)]:py-5 min-[1101px]:gap-4 min-[1101px]:px-[22px] min-[1101px]:py-[25px]"><span className="mr-1.5 grid size-[43px] shrink-0 place-items-center rounded-[15px] bg-[#edf5fd] text-[#3687cd] md:mr-0 [@media(width>=768px)_and_(width<1101px)]:size-[35px] min-[1101px]:size-[46px]"><CalendarDays size={23} /></span><div><p className="text-[9px] font-bold tracking-[1.3px] text-[#8a99ac]">EDIÇÃO</p><strong className="mt-[5px] block text-2xl leading-[1.15] tracking-[-0.5px] md:text-[27px]">{edicao.year}</strong><small className="mt-[7px] block text-[11px] text-[#8a99ac]">{edicao.status === "ACTIVE" ? "Colônia em andamento" : edicao.readOnly ? "Histórico preservado" : "Preparação da colônia"}</small></div></article>
      <article className="flex items-center gap-2.5 rounded-[19px] border border-[#e2e9f1] bg-white p-[19px] shadow-[0_2px_3px_#18324b05] [@media(width>=768px)_and_(width<1101px)]:px-3.5 [@media(width>=768px)_and_(width<1101px)]:py-5 min-[1101px]:gap-4 min-[1101px]:px-[22px] min-[1101px]:py-[25px]"><span className="mr-1.5 grid size-[43px] shrink-0 place-items-center rounded-[15px] bg-[#f2efff] text-[#8970cc] md:mr-0 [@media(width>=768px)_and_(width<1101px)]:size-[35px] min-[1101px]:size-[46px]"><ListTodo size={23} /></span><div><p className="text-[9px] font-bold tracking-[1.3px] text-[#8a99ac]">{resumo.dados?.purchases !== undefined ? "COMPRAS" : "TAREFAS PENDENTES"}</p><strong className="mt-[5px] block text-2xl leading-[1.15] tracking-[-0.5px] md:text-[27px]">{resumo.carregando ? "…" : resumo.erro ? "—" : String(resumo.dados?.pendingTasks ?? resumo.dados?.purchases ?? "—")}</strong><small className="mt-[7px] block text-[11px] text-[#8a99ac]">{edicao.role === "COORDINATION" ? "Aguardando sua aprovação" : "No seu escopo de acesso"}</small></div></article>
      <article className="flex items-center gap-2.5 rounded-[19px] border border-[#e2e9f1] bg-white p-[19px] shadow-[0_2px_3px_#18324b05] [@media(width>=768px)_and_(width<1101px)]:px-3.5 [@media(width>=768px)_and_(width<1101px)]:py-5 min-[1101px]:gap-4 min-[1101px]:px-[22px] min-[1101px]:py-[25px]"><span className="mr-1.5 grid size-[43px] shrink-0 place-items-center rounded-[15px] bg-[#fff7e9] text-[#d7a04b] md:mr-0 [@media(width>=768px)_and_(width<1101px)]:size-[35px] min-[1101px]:size-[46px]"><ClipboardList size={23} /></span><div><p className="text-[9px] font-bold tracking-[1.3px] text-[#8a99ac]">PERÍODO DA COLÔNIA</p><strong className="mt-[5px] block text-[19px] leading-[1.15] tracking-[-0.4px] [@media(width>=768px)_and_(width<1101px)]:text-sm min-[1101px]:text-[17px]">{edicao.startDate.split("-").reverse().slice(0,2).join("/")} — {edicao.endDate.split("-").reverse().slice(0,2).join("/")}</strong><small className="mt-[7px] block text-[11px] text-[#8a99ac]">Idade de referência: {edicao.ageReferenceDate.split("-").reverse().join("/")}</small></div></article>
    </div>
    <details className="group overflow-hidden rounded-[18px] border border-[#e3eaf2] bg-white"><summary className="flex cursor-pointer list-none items-center justify-between px-[19px] py-[19px] text-xs font-semibold text-[#60758f] group-open:border-b group-open:border-[#edf1f6] md:px-[23px]"><span className="flex items-center gap-3"><CalendarDays size={21} />Configurações da edição</span><ArrowUpRight size={18} /></summary>
    <section className="grid gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]">
      <h2 className="text-xl font-bold tracking-[-0.45px] text-[#344b65]">Edição</h2>
      <p>De {edicao.startDate.split("-").reverse().join("/")} a {edicao.endDate.split("-").reverse().join("/")}. A idade é calculada em {edicao.ageReferenceDate.split("-").reverse().join("/")}.</p>
      {edicao.role === "COORDINATION" && !edicao.readOnly && <Button variant="outline" onClick={() => criarEstrutura(edicao.id).then(() => setAviso("Turmas e equipes padrão criadas.")).catch((motivo) => setErro(mensagemDeErro(motivo)))}>Criar turmas e equipes</Button>}
    {edicao.role === "COORDINATION" && !edicao.readOnly && <form className="grid gap-3 sm:grid-cols-[1fr_auto]" onSubmit={(evento) => enviarFormulario(evento, async () => {
        const resultado = await atualizarReferencia(edicao.id, referencia);
        setAviso(resultado.warning ?? "Data de referência atualizada.");
      }, setErro, setAviso, "Data de referência atualizada.", setEnviandoReferencia)}>
        <Campo rotulo="Data usada para a idade"><SeletorData valor={referencia} aoMudar={setReferencia} /></Campo>
        <Button className="sm:self-end" type="submit" loading={enviandoReferencia}>Salvar data</Button>
      </form>}
      {edicao.status === "DRAFT" && edicao.role === "COORDINATION" && <Button onClick={() => ativarEdicao(edicao.id).then(() => setAviso("Edição ativada.")).catch((motivo) => setErro(mensagemDeErro(motivo)))}>Ativar edição</Button>}
    </section></details>
    {edicao.role === "KITCHEN" && <p className="rounded-[20px] bg-card p-5">O preparo do dia fica na tela Cozinha: presentes, restrições alimentares e cardápio. Medicação e contatos não aparecem ali.</p>}
    {edicao.role === "FINANCE" && <p className="rounded-[20px] bg-card p-5 text-3xl font-bold text-[#344b65]">Saldo {String(resumo.dados?.balance ?? "…")}</p>}
    <EstadoConsulta erro={resumo.erro} carregando={resumo.carregando} rotulo="Carregando o painel…"><Vazio>{edicao.readOnly ? "Edição encerrada. A consulta continua disponível." : "Os dados deste painel respeitam sua função e a edição selecionada."}</Vazio></EstadoConsulta>
    {edicao.role === "COORDINATION" && edicao.status === "ACTIVE" && <details className="group overflow-hidden rounded-[18px] border border-[#e3eaf2] bg-white"><summary className="flex cursor-pointer list-none items-center justify-between px-[19px] py-[19px] text-xs font-semibold text-[#aa6c74] group-open:border-b group-open:border-[#edf1f6] md:px-[23px]">Encerramento da edição <ArrowUpRight size={18} /></summary><form className="grid gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]" onSubmit={async (evento) => {
      evento.preventDefault();
      if (encerrando.current) return;
      encerrando.current = true;
      setEnviandoEncerramento(true);
      setErro("");
      try {
        if (!pendencias) {
          setPendencias((await preverEncerramento(edicao.id)).warnings);
          setAviso("Confira as pendências. Envie novamente para encerrar.");
          return;
        }
        await encerrarEdicao(edicao.id, justificativa);
        setAviso("Edição encerrada. Ela não pode ser reaberta.");
      } catch (motivo) { setErro(mensagemDeErro(motivo)); }
      finally { encerrando.current = false; setEnviandoEncerramento(false); }
    }}>
      <h2 className="text-xl font-bold tracking-[-0.45px] text-[#344b65]">Encerrar edição</h2>
      <p className="text-sm">O primeiro envio mostra as pendências. O segundo encerra de fato e a edição não reabre.</p>
      {pendencias && (pendencias.length ? <ul className="list-disc pl-5 text-sm">{pendencias.map((pendencia) => <li key={pendencia}>{pendencia}</li>)}</ul> : <p className="text-sm">Nenhuma pendência encontrada.</p>)}
      <Campo rotulo="Justificativa"><AreaTexto value={justificativa} onChange={(evento) => setJustificativa(evento.target.value)} /></Campo>
      <Button type="submit" variant="danger" loading={enviandoEncerramento}>Encerrar mesmo com pendências</Button>
    </form></details>}
    {erro && <Alerta>{erro}</Alerta>}{aviso && <Aviso>{aviso}</Aviso>}
  </div>;
}
