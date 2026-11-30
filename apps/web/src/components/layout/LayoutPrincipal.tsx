import type { ReactNode } from "react";
import { ChevronRight, Tent } from "lucide-react";
import { roleLabels } from "@colonia/shared";
import { Alerta } from "@/components/ui/Alerta";
import { Campo } from "@/components/ui/Campo";
import { Seletor } from "@/components/ui/Seletor";
import { Aviso } from "@/components/ui/Aviso";
import { BarraLateral } from "@/components/layout/BarraLateral";
import { Cabecalho } from "@/components/layout/Cabecalho";
import { descricoesModulo, iconesModulo, rotulosModulo } from "@/lib/navegacao";
import { cn } from "@/lib/utils";
import type { IdModulo } from "@/types/pagina";
import type { NotaInterna } from "@/types/notificacao";

type EdicaoOpcao = { id: string; name: string; year: number };

type PropriedadesLayout = {
  recolhida: boolean;
  menuAberto: boolean;
  modulo: IdModulo;
  modulos: IdModulo[];
  nome: string;
  anoEdicao?: number;
  nomeEdicao?: string;
  papel?: string;
  somenteLeitura?: boolean;
  situacaoEdicao?: string;
  variasEdicoes: boolean;
  edicoes: EdicaoOpcao[];
  edicaoId?: string;
  exibirNotas: boolean;
  notas: NotaInterna[];
  erro: string;
  aoAlternarRecolhimento: () => void;
  aoAbrirMenu: () => void;
  aoFecharMenu: () => void;
  aoEscolherModulo: (modulo: IdModulo) => void;
  aoAlternarNotas: () => void;
  aoMarcarNota: (id: string) => void;
  aoEscolherEdicao: (id: string) => void;
  children: ReactNode;
};

export function LayoutPrincipal({ recolhida, menuAberto, modulo, modulos, nome, anoEdicao, nomeEdicao, papel, somenteLeitura, situacaoEdicao, variasEdicoes, edicoes, edicaoId, exibirNotas, notas, erro, aoAlternarRecolhimento, aoAbrirMenu, aoFecharMenu, aoEscolherModulo, aoAlternarNotas, aoMarcarNota, aoEscolherEdicao, children }: PropriedadesLayout) {
  const apresentacaoPropria = modulo === "children" || modulo === "enrollment";
  const atalhos = modulos.filter(item => item !== "home" && item !== "reports" && item !== "sponsors").slice(0, 6);
  return <div className="flex min-h-dvh items-stretch max-md:block">
    {menuAberto && <button className="bg-[#162b4666] backdrop-blur-[3px] max-md:fixed max-md:inset-0 max-md:z-[25] max-md:block md:hidden" aria-label="Fechar menu" onClick={aoFecharMenu} />}
    <BarraLateral menuAberto={menuAberto} recolhida={recolhida} modulos={modulos} modulo={modulo} nome={nome} aoAlternarRecolhimento={aoAlternarRecolhimento} aoFecharMenu={aoFecharMenu} aoEscolherModulo={aoEscolherModulo} />
    <div className="min-w-0 flex-[1_1_auto]">
      <Cabecalho aoAbrirMenu={aoAbrirMenu} modulo={modulo} anoEdicao={anoEdicao} somenteLeitura={somenteLeitura} situacaoEdicao={situacaoEdicao} exibirNotas={exibirNotas} aoAlternarNotas={aoAlternarNotas} haNotasPendentes={notas.some(nota => !nota.readAt)} />
      <main className="mx-auto grid max-w-[1600px] content-start gap-[21px] px-[17px] pt-4 pb-[35px] max-md:[&>div]:min-w-0 [@media(width>=768px)_and_(width<1101px)]:gap-[25px] [@media(width>=768px)_and_(width<1101px)]:p-[25px] min-[1101px]:gap-[25px] min-[1101px]:px-[38px] min-[1101px]:pt-6 min-[1101px]:pb-[55px]">
      {!apresentacaoPropria ? <p className="max-w-[65ch] text-[13px] leading-relaxed text-muted-foreground">{descricoesModulo[modulo]}</p> : null}
      {modulo === "home" && <section className="relative grid min-h-[240px] grid-cols-1 items-center gap-[23px] overflow-hidden rounded-[21px] border border-[#d8e9f8] bg-[radial-gradient(ellipse_at_96%_100%,#ddecfa_0%,transparent_57%),linear-gradient(120deg,#f1f8ff,#fff_64%)] p-[25px] shadow-[0_3px_4px_#1c549008,0_15px_40px_#287bcd05] md:grid-cols-[1.3fr_1fr] md:rounded-[25px] [@media(width>=768px)_and_(width<1101px)]:gap-[22px] [@media(width>=768px)_and_(width<1101px)]:p-7 min-[1101px]:gap-[35px] min-[1101px]:px-[38px] min-[1101px]:py-[34px]"><div><p className="mb-[9px] text-[9px] font-[750] tracking-[2px] text-[#287bcd]">CUIDAR, ORGANIZAR E CONECTAR</p><h2 className="text-[27px] leading-[1.35] font-[720] tracking-[-0.45px] text-[#263c57] [@media(width>=768px)_and_(width<1101px)]:text-[25px] min-[1101px]:text-[30px]">Olá, <span className="text-[#287bcd]">{nome.split(" ")[0]}.</span><br />Vamos fazer um grande dia?</h2><p className="mt-3 text-xs text-[#7b8ea5]">{nomeEdicao} {anoEdicao} · Cada detalhe faz a diferença.</p><div className="mt-[19px] flex gap-[5px]"><i className="h-[3px] w-[29px] rounded-[5px] bg-[#69a8df]" /><i className="h-[3px] w-2 rounded-[5px] bg-[#c1daf1]" /><i className="h-[3px] w-2 rounded-[5px] bg-[#c1daf1]" /></div></div><div className="relative max-w-none justify-self-stretch rounded-[18px] border border-[#e0ebf6] bg-[#ffffffb8] p-[19px] md:max-w-[310px] md:justify-self-end md:p-[23px]"><span className="float-right mb-3 ml-[13px] text-[#8ab7e0]"><Tent size={30} /></span><small className="block text-[8px] font-bold tracking-[1.4px] text-[#8799ad]">SEU ESPAÇO NA COLÔNIA</small><strong className="mt-2 block text-[15px] text-[#36526f] md:text-[18px]">{papel ? roleLabels[papel] : "Minha conta"}</strong><p className="mt-2.5 text-xs leading-[1.7] text-[#8798ab]">Organize sua rotina e acompanhe o que precisa da sua atenção.</p></div></section>}
      {modulo === "home" && <section><div className="mb-4 flex items-center justify-between"><div><p className="mb-[9px] text-[9px] font-[750] tracking-[2px] text-[#287bcd]">SUA ROTINA</p><h2 className="text-lg font-[650] tracking-[-0.45px] text-[#344b65]">A colônia ao seu alcance</h2></div><span className="text-[10px] text-[#8d9eb1] max-[480px]:hidden">Acessos rápidos</span></div><div className="grid grid-cols-2 gap-2.5 min-[481px]:gap-[15px] min-[1001px]:grid-cols-3">{atalhos.map((item, indice) => { const Icone = iconesModulo[item]; return <button className="flex flex-col items-start rounded-[17px] border border-[#e1eaf3] bg-white p-[17px] text-left shadow-[0_2px_4px_#1c549005] hover:border-[#a9cdeb] hover:shadow-[0_7px_22px_#287bcd0a] min-[481px]:rounded-[20px] min-[481px]:p-[23px]" key={item} onClick={() => aoEscolherModulo(item)}><span className={cn("mb-4 grid size-[42px] place-items-center rounded-[13px]", indice === 1 ? "bg-[#f4effc] text-[#9874c6]" : indice === 2 ? "bg-[#eff9f5] text-[#489b85]" : "bg-[#f0f6fc] text-[#4a8cc7]")}><Icone size={21} /></span><strong className="text-[15px] text-[#31475f]">{rotulosModulo[item]}</strong><p className="mt-[7px] max-w-[35ch] text-xs leading-[1.75] text-[#8192a7]">{descricoesModulo[item]}</p><span className="mt-[17px] flex items-center gap-1 text-[11px] text-[#3981be]">Acessar <ChevronRight size={14} /></span></button>; })}</div></section>}
      {somenteLeitura && <Aviso>Edição encerrada. Os registros estão disponíveis para consulta.</Aviso>}
      {variasEdicoes && !apresentacaoPropria && <Campo rotulo="Edição"><Seletor valor={edicaoId ?? ""} aoMudar={aoEscolherEdicao} opcoes={edicoes.map((item) => ({ valor: item.id, rotulo: `${item.name} ${item.year}` }))} /></Campo>}
      {erro && <Alerta>{erro}</Alerta>}
      {exibirNotas && !notas.some(nota => !nota.readAt) && <Aviso>Você está em dia. Nenhuma notificação pendente.</Aviso>}
      {exibirNotas && notas.some((nota) => !nota.readAt) && <div className="grid gap-2">{notas.filter((nota) => !nota.readAt).map((nota) => <button key={nota.id} className="rounded-xl bg-secondary p-3 text-left" onClick={() => aoMarcarNota(nota.id)}><strong>{nota.title}</strong><p className="text-sm">{nota.body}</p></button>)}</div>}
      {children}
      </main>
    </div>
  </div>;
}
