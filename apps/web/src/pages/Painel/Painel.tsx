import { useEffect, useRef, useState } from "react";
import { selectOperationalDay, todayInSaoPaulo } from "@colonia/shared";
import type { PropriedadesPagina } from "@/types/pagina";
import { CronogramaDia } from "./components/CronogramaDia";
import { diasDaEdicao, selecionarDiaColonia } from "./painel.apresentacao";

function diasOperacionais(edicao: PropriedadesPagina["edicao"]) {
  if (edicao.operatingDays.length > 0) return [...edicao.operatingDays].sort();
  return diasDaEdicao(edicao.startDate, edicao.endDate);
}

function diaSugerido(edicao: PropriedadesPagina["edicao"]) {
  if (edicao.operatingDays.length > 0) return selectOperationalDay(edicao.operatingDays, todayInSaoPaulo());
  return selecionarDiaColonia(edicao.startDate, edicao.endDate, todayInSaoPaulo());
}

export function Painel({ edicao, dia, definirDia }: PropriedadesPagina) {
  const dias = diasOperacionais(edicao);
  const sugerido = diaSugerido(edicao);
  const [escolha, setEscolha] = useState(sugerido);
  const edicaoVista = useRef(edicao.id);
  const assinaturaDias = useRef(dias.join(","));
  if (edicaoVista.current !== edicao.id || assinaturaDias.current !== dias.join(",")) {
    edicaoVista.current = edicao.id;
    assinaturaDias.current = dias.join(",");
    setEscolha(sugerido);
  }
  const diaVisivel = dias.includes(escolha) ? escolha : sugerido;

  useEffect(() => {
    if (dia !== diaVisivel) definirDia(diaVisivel);
  }, [dia, diaVisivel, definirDia]);

  return (
    <div className="grid gap-4">
      <CronogramaDia edicao={edicao} dias={dias} dia={diaVisivel} definirDia={setEscolha} />
    </div>
  );
}
