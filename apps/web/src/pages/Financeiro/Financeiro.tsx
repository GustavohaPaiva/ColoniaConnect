import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { SeletorData } from "@/components/ui/SeletorData";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { useRecurso } from "@/hooks/useRecurso";
import { mensagemDeErro } from "@/lib/erros";
import { enviarFormulario } from "@/lib/formulario";
import type { Caixa } from "./financeiro.types";
import { estornarLancamento, lancarMovimento, listarCompras, obterCaixa, registrarCompra } from "./financeiro.api";
import { permite } from "@/lib/permissoes";
import type { PropriedadesPagina } from "@/types/pagina";

export function Financeiro({ edicao }: PropriedadesPagina) {
  const veCaixa = permite(edicao, "finance:read");
  const podeLancar = permite(edicao, "finance:write") && !edicao.readOnly;
  const podeEstornar = permite(edicao, "finance:reverse") && !edicao.readOnly;
  const veCompras = permite(edicao, "purchases:read");
  const podeComprar = permite(edicao, "purchases:write") && !edicao.readOnly;
  const caixa = useRecurso(async (): Promise<Caixa> => veCaixa ? obterCaixa(edicao.id) : { balance: null, entries: [] }, [edicao.id, veCaixa]);
  const compras = useRecurso(() => veCompras ? listarCompras(edicao.id) : Promise.resolve([]), [edicao.id, veCompras]);
  const [lancamento, setLancamento] = useState({ direction: "IN", amount: "", description: "", occurredOn: edicao.startDate, category: "" });
  const [compra, setCompra] = useState({ amount: "", description: "", occurredOn: edicao.startDate, notes: "" });
  const [chave, setChave] = useState(() => crypto.randomUUID());
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviandoLancamento, setEnviandoLancamento] = useState(false);
  const [enviandoCompra, setEnviandoCompra] = useState(false);
  return <div className="grid gap-4">
    {caixa.dados?.balance != null && <p className="rounded-[20px] bg-brand p-5 text-4xl font-bold text-white">Saldo R$ {caixa.dados.balance}</p>}
    {veCaixa && <table className="w-full overflow-hidden rounded-xl bg-card text-sm"><tbody>{caixa.dados?.entries.map((item) => <tr key={String(item.id)} className="border-b border-border"><td className="p-2">{item.occurredOn}</td><td>{item.direction === "IN" ? "Entrada" : "Saída"}</td><td>{item.amount}</td><td>{item.description}</td><td>{podeEstornar && !item.reversesId && <Button variant="outline" onClick={() => estornarLancamento(edicao.id, item.id).then(() => caixa.recarregar()).catch((motivo) => setErro(mensagemDeErro(motivo)))}>Estornar</Button>}</td></tr>)}</tbody></table>}
    {podeLancar && <form className="grid gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]" onSubmit={(evento) => enviarFormulario(evento, async () => { await lancarMovimento(edicao.id, lancamento); caixa.recarregar(); }, setErro, setAviso, "Lançamento registrado.", setEnviandoLancamento)}>
      <h2 className="font-bold tracking-[-0.45px] text-[#344b65]">Entrada ou saída já realizada</h2>
      <Campo rotulo="Tipo"><Seletor valor={lancamento.direction} aoMudar={(valor) => setLancamento({ ...lancamento, direction: valor })} opcoes={[{ valor: "IN", rotulo: "Entrada" }, { valor: "OUT", rotulo: "Saída" }]} /></Campo>
      <Campo rotulo="Valor"><Entrada value={lancamento.amount} onChange={(evento) => setLancamento({ ...lancamento, amount: evento.target.value })} placeholder="10.50" /></Campo>
      <Campo rotulo="Data"><SeletorData valor={lancamento.occurredOn} aoMudar={(valor) => setLancamento({ ...lancamento, occurredOn: valor })} /></Campo>
      <Campo rotulo="Categoria"><Entrada value={lancamento.category} onChange={(evento) => setLancamento({ ...lancamento, category: evento.target.value })} /></Campo>
      <Campo rotulo="Descrição"><Entrada value={lancamento.description} onChange={(evento) => setLancamento({ ...lancamento, description: evento.target.value })} /></Campo>
      <Button type="submit" loading={enviandoLancamento}>Lançar</Button>
    </form>}
    {podeComprar && <form className="grid gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]" onSubmit={(evento) => enviarFormulario(evento, async () => { await registrarCompra(edicao.id, compra, chave); setChave(crypto.randomUUID()); compras.recarregar(); }, setErro, setAviso, "Compra registrada como uma única saída.", setEnviandoCompra)}>
      <h2 className="font-bold tracking-[-0.45px] text-[#344b65]">Compra realizada</h2>
      <p className="text-sm">O registro já é a saída financeira. Não lance a mesma compra de novo no caixa.</p>
      <Campo rotulo="Descrição"><Entrada value={compra.description} onChange={(evento) => setCompra({ ...compra, description: evento.target.value })} /></Campo>
      <Campo rotulo="Valor"><Entrada value={compra.amount} onChange={(evento) => setCompra({ ...compra, amount: evento.target.value })} placeholder="10.50" /></Campo>
      <Campo rotulo="Data"><SeletorData valor={compra.occurredOn} aoMudar={(valor) => setCompra({ ...compra, occurredOn: valor })} /></Campo>
      <Campo rotulo="Observação, se houver"><Entrada value={compra.notes} onChange={(evento) => setCompra({ ...compra, notes: evento.target.value })} /></Campo>
      <Button type="submit" loading={enviandoCompra}>Registrar compra</Button>
    </form>}
    {veCompras && <ul className="grid gap-2">{compras.dados?.map((item) => <li key={String(item.id)} className="rounded-xl bg-card p-3">{item.description} · R$ {item.amount}</li>)}</ul>}
    {erro && <Alerta>{erro}</Alerta>}{aviso && <Aviso>{aviso}</Aviso>}
  </div>;
}
