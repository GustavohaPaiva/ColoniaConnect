import { useState } from "react";
import { Alerta } from "@/components/ui/Alerta";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/Campo";
import { AreaTexto } from "@/components/ui/Entrada";
import { enviarFormulario } from "@/lib/formulario";
import {
  diaDoRelato,
  rascunhoValido,
  tituloDoRelato,
} from "../diario.apresentacao";
import type { RascunhoRelato } from "../diario.types";

export function FormularioRelato({
  inicial,
  dia,
  rotuloEnvio,
  aoEnviar,
  aoCancelar,
}: {
  inicial: RascunhoRelato;
  dia?: string;
  rotuloEnvio: string;
  aoEnviar: (valor: RascunhoRelato) => Promise<void>;
  aoCancelar: () => void;
}) {
  const [texto, setTexto] = useState(inicial.body);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const valido = rascunhoValido({ ...inicial, body: texto });

  return (
    <form
      className="grid gap-3 rounded-[22px] border border-[#e2e9f1] bg-[#f8fbfe] p-4 mb-4"
      onSubmit={(evento) =>
        enviarFormulario(
          evento,
          async () => {
            const body = texto.trim();
            if (!rascunhoValido({ ...inicial, body }))
              throw new Error("Escreva o relato.");
            await aoEnviar({
              kind: inicial.kind,
              title: tituloDoRelato(body),
              body,
            });
          },
          setErro,
          () => {},
          rotuloEnvio,
          setEnviando,
        )
      }
    >
      {dia ? (
        <p className="text-sm text-[#5d738c]">
          Este relato fica no dia {diaDoRelato(dia)}.
        </p>
      ) : null}
      {erro ? <Alerta>{erro}</Alerta> : null}
      <Campo rotulo="Relato">
        <AreaTexto
          value={texto}
          maxLength={2000}
          placeholder="Escreva o que aconteceu na turma."
          onChange={(evento) => setTexto(evento.target.value)}
        />
      </Campo>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="submit"
          loading={enviando}
          disabled={!valido}
          className="w-full"
        >
          {rotuloEnvio}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={aoCancelar}
          disabled={enviando}
          className="w-full"
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}
