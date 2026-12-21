import { useEffect, useRef, useState } from "react";
import { isPreparatoryDate, operationalEditionDays, todayInSaoPaulo } from "@colonia/shared";
import type { PropriedadesPagina } from "@/types/pagina";
import { CronogramaDia } from "./components/CronogramaDia";
import { ResponsaveisApresentacoes } from "./components/ResponsaveisApresentacoes";
import { SeletorDiaPainel } from "./components/SeletorDiaPainel";
import { diaOficialInicial, diasOficiaisOrdenados } from "./painel.apresentacao";

export function Painel({ edicao, dia, definirDia }: PropriedadesPagina) {
  const dias = diasOficiaisOrdenados(edicao.operatingDays);
  const sugerido = diaOficialInicial(dias, todayInSaoPaulo());
  const [escolha, setEscolha] = useState(sugerido);
  const edicaoVista = useRef(edicao.id);
  const assinaturaDias = useRef(dias.join(","));
  const assinatura = dias.join(",");
  const edicaoMudou = edicaoVista.current !== edicao.id;
  const diasMudaram = assinaturaDias.current !== assinatura;
  const forcarSugerido = edicaoMudou || (diasMudaram && !dias.includes(escolha));
  if (edicaoMudou || diasMudaram) {
    edicaoVista.current = edicao.id;
    assinaturaDias.current = assinatura;
    if (forcarSugerido && escolha !== sugerido) setEscolha(sugerido);
  }
  const diaVisivel = forcarSugerido || !dias.includes(escolha) ? sugerido : escolha;
  const diaPreparatorio = isPreparatoryDate(diaVisivel);
  const diasOperacionais = operationalEditionDays(dias);

  useEffect(() => {
    if (diaVisivel && dia !== diaVisivel) definirDia(diaVisivel);
  }, [dia, diaVisivel, definirDia]);

  function escolherDia(proximo: string) {
    if (dias.includes(proximo)) setEscolha(proximo);
  }

  return (
    <div className="grid min-w-0 gap-8">
      <SeletorDiaPainel dias={dias} dia={diaVisivel} aoMudar={escolherDia} />
      {dias.length > 0 ? (
        <>
          {diaPreparatorio ? null : (
            <ResponsaveisApresentacoes edicao={edicao} dias={diasOperacionais} dia={diaVisivel} definirDia={escolherDia} />
          )}
          <CronogramaDia edicao={edicao} dias={dias} dia={diaVisivel} definirDia={escolherDia} />
        </>
      ) : null}
    </div>
  );
}
