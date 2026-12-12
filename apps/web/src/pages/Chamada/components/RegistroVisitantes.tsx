import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { Entrada } from "@/components/ui/Entrada";
import { enviarFormulario } from "@/lib/formulario";

export function RegistroVisitantes({ quantidadeAtual, podeSalvar, aoSalvar }: {
  quantidadeAtual: number | null;
  podeSalvar: boolean;
  aoSalvar: (quantidade: number) => Promise<void>;
}) {
  const [quantidade, setQuantidade] = useState(quantidadeAtual === null ? "" : String(quantidadeAtual));
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    setQuantidade(quantidadeAtual === null ? "" : String(quantidadeAtual));
  }, [quantidadeAtual]);

  return (
    <section className="rounded-[22px] border border-[#e2e9f1] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5" aria-labelledby="chamada-visitantes">
      <h2 id="chamada-visitantes" className="text-lg font-bold tracking-[-0.03em] text-[#243b56]">Visitantes</h2>
      <p className="mt-1 text-sm text-[#5d738c]">
        {quantidadeAtual === null ? "Nenhum total informado neste dia." : `${quantidadeAtual} ${quantidadeAtual === 1 ? "visitante informado" : "visitantes informados"} neste dia.`}
        {" "}O registro é exclusivo da coordenação geral.
      </p>
      {podeSalvar ? (
        <form className="mt-4 grid gap-3" onSubmit={(evento) => enviarFormulario(evento, async () => {
          const total = Number(quantidade);
          if (!Number.isInteger(total) || total < 0 || total > 500) throw new Error("Informe um número inteiro de 0 a 500.");
          await aoSalvar(total);
        }, setErro, setAviso, "Visitantes informados.", setEnviando)}>
          <Campo rotulo="Visitantes no dia, sem cadastro nominal">
            <Entrada inputMode="numeric" value={quantidade} onChange={(evento) => setQuantidade(evento.target.value)} />
          </Campo>
          {erro ? <Alerta>{erro}</Alerta> : null}
          {aviso ? <Aviso>{aviso}</Aviso> : null}
          <Button type="submit" loading={enviando}>Salvar visitantes</Button>
        </form>
      ) : null}
    </section>
  );
}
