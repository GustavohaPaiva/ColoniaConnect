import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { Vazio } from "@/components/ui/Vazio";
import { useRecurso } from "@/hooks/useRecurso";
import { enviarFormulario } from "@/lib/formulario";
import { permite } from "@/lib/permissoes";
import { lancarRecebimento, listarPatrocinadores, salvarPatrocinador } from "./patrocinadores.api";
import type { PropriedadesPagina } from "@/types/pagina";

export function Patrocinadores({ edicao }: PropriedadesPagina) {
  const patrocinadores = useRecurso(() => listarPatrocinadores(edicao.id), [edicao.id]);
  const [formulario, setFormulario] = useState({ name: "", contact: "", promisedSupport: "", delivery: "", counterpart: "" });
  const [recebimento, setRecebimento] = useState({ sponsorId: "", amount: "", occurredOn: edicao.startDate, description: "Apoio recebido" });
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviandoCadastro, setEnviandoCadastro] = useState(false);
  const [enviandoRecebimento, setEnviandoRecebimento] = useState(false);
  return <div className="grid gap-4 md:grid-cols-2">
    {patrocinadores.dados?.map((patrocinador) => <article key={patrocinador.id} className="rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]"><h2 className="text-xl font-bold tracking-[-0.45px] text-[#344b65]">{patrocinador.name}</h2><p>Prometido: {patrocinador.promisedSupport}</p><p>Recebido em dinheiro: R$ {patrocinador.received}</p><p className="text-sm">O apoio prometido não entra no caixa.</p><p>{patrocinador.delivery} {patrocinador.counterpart}</p></article>)}
    {!patrocinadores.dados?.length && <Vazio>Nenhum patrocinador cadastrado.</Vazio>}
    {permite(edicao, "sponsors:write") && !edicao.readOnly && <form className="grid gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]" onSubmit={(evento) => enviarFormulario(evento, async () => { await salvarPatrocinador(edicao.id, formulario); patrocinadores.recarregar(); }, setErro, setAviso, "Patrocinador registrado.", setEnviandoCadastro)}>
      {(["name", "contact", "promisedSupport", "delivery", "counterpart"] as const).map((campo) => <Campo key={campo} rotulo={campo === "name" ? "Nome" : campo === "contact" ? "Contato" : campo === "promisedSupport" ? "Apoio prometido" : campo === "delivery" ? "Entrega" : "Contrapartida"}><Entrada value={formulario[campo]} onChange={(evento) => setFormulario({ ...formulario, [campo]: evento.target.value })} /></Campo>)}
      <Button type="submit" loading={enviandoCadastro}>Salvar patrocinador</Button>
    </form>}
    {permite(edicao, "finance:write") && !edicao.readOnly && <form className="grid gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]" onSubmit={(evento) => enviarFormulario(evento, async () => { await lancarRecebimento(edicao.id, recebimento.sponsorId, { amount: recebimento.amount, occurredOn: recebimento.occurredOn, description: recebimento.description }); patrocinadores.recarregar(); }, setErro, setAviso, "Recebimento lançado no financeiro, sem duplicar o apoio prometido.", setEnviandoRecebimento)}>
      <Campo rotulo="Patrocinador"><Seletor valor={recebimento.sponsorId} aoMudar={(valor) => setRecebimento({ ...recebimento, sponsorId: valor })} opcoes={[{ valor: "", rotulo: "Escolha" }, ...(patrocinadores.dados?.map((patrocinador) => ({ valor: patrocinador.id, rotulo: patrocinador.name })) ?? [])]} /></Campo>
      <Campo rotulo="Valor recebido"><Entrada value={recebimento.amount} onChange={(evento) => setRecebimento({ ...recebimento, amount: evento.target.value })} placeholder="10.50" /></Campo>
      <Button type="submit" loading={enviandoRecebimento}>Lançar recebimento</Button>
    </form>}
    {erro && <Alerta>{erro}</Alerta>}{aviso && <Aviso>{aviso}</Aviso>}
  </div>;
}
