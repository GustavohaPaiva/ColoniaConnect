import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Aviso } from "@/components/ui/Aviso";
import { Alerta } from "@/components/ui/Alerta";
import { useRecurso } from "@/hooks/useRecurso";
import { mensagemDeErro } from "@/lib/erros";
import { listarContas, redefinirSenha } from "../voluntarios.api";

export function ContasAcesso({ somenteLeitura }: { somenteLeitura: boolean }) {
  const contas = useRecurso(() => listarContas(), []);
  const [senhaTemporaria, setSenhaTemporaria] = useState("");
  const [erro, setErro] = useState("");
  return (
    <section className="grid gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-4 shadow-[0_2px_4px_#223b5b05] sm:p-5">
      <div>
        <h2 className="text-sm font-bold tracking-[-0.2px] text-[#243b56]">Contas de acesso</h2>
        <p className="mt-1 text-sm text-[#6d8298]">A conta continua separada do cadastro da pessoa. Redefinir a senha não cria nem altera um voluntário.</p>
      </div>
      {contas.erro ? <Alerta>{contas.erro}</Alerta> : null}
      <ul className="grid gap-2">
        {contas.dados?.map((conta) => (
          <li key={conta.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f8fbfe] px-3 py-3">
            <span className="text-sm text-[#243b56]">{conta.name} · {conta.username}</span>
            {somenteLeitura ? null : (
              <Button variant="outline" onClick={() => redefinirSenha(conta.id).then((resultado) => { setErro(""); setSenhaTemporaria(resultado.temporaryPassword); }).catch((motivo) => setErro(mensagemDeErro(motivo)))}>Redefinir senha</Button>
            )}
          </li>
        ))}
      </ul>
      {contas.dados && contas.dados.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma conta cadastrada.</p> : null}
      {senhaTemporaria ? <Aviso>Senha temporária, mostrada só agora: {senhaTemporaria}. Informe à pessoa por um canal da organização. No próximo acesso, a troca é obrigatória.</Aviso> : null}
      {erro ? <Alerta>{erro}</Alerta> : null}
    </section>
  );
}
