import { useState } from "react";
import { roleLabels } from "@colonia/shared";
import { Button } from "@/components/ui/button";
import { Entrada } from "@/components/ui/Entrada";
import { Seletor } from "@/components/ui/Seletor";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Campo } from "@/components/ui/Campo";
import { useRecurso } from "@/hooks/useRecurso";
import { enviarFormulario } from "@/lib/formulario";
import { mensagemDeErro } from "@/lib/erros";
import { cadastrarColaborador, listarContas, listarEquipesColaborador, listarTurmasEquipe, listarVoluntarios, redefinirSenha } from "./equipe.api";
import type { PropriedadesPagina } from "@/types/pagina";

export function Equipe({ edicao }: PropriedadesPagina) {
  const pessoas = useRecurso(() => listarVoluntarios(edicao.id), [edicao.id]);
  const contas = useRecurso(() => edicao.role === "COORDINATION" ? listarContas() : Promise.resolve([]), [edicao.role]);
  const turmas = useRecurso(() => listarTurmasEquipe(edicao.id), [edicao.id]);
  const equipes = useRecurso(() => listarEquipesColaborador(edicao.id), [edicao.id]);
  const [formulario, setFormulario] = useState({ fullName: "", phone: "", role: "MONITOR", teamId: "", classroomId: "", username: "" });
  const [senhaTemporaria, setSenhaTemporaria] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);
  return <div className="grid gap-4">
    <ul className="grid gap-2">{pessoas.dados?.map((pessoa) => <li key={String(pessoa.volunteerId)} className="rounded-xl bg-card p-3"><strong>{String(pessoa.name)}</strong><p className="text-sm">{roleLabels[String(pessoa.role)] ?? pessoa.role} · {pessoa.account ? "Tem conta" : "Somente cadastro"}</p></li>)}</ul>
    {edicao.role === "COORDINATION" && !edicao.readOnly && <form className="grid gap-3 rounded-[21px] border border-[#e2e9f1] bg-card p-[25px] shadow-[0_2px_4px_#223b5b05] max-md:p-[19px]" onSubmit={(evento) => enviarFormulario(evento, async () => {
      const resultado = await cadastrarColaborador(edicao.id, { ...formulario, teamId: formulario.teamId || null, classroomId: formulario.classroomId || null, username: formulario.username || undefined, phone: formulario.phone || undefined });
      setSenhaTemporaria(resultado.temporaryPassword ?? ""); pessoas.recarregar(); contas.recarregar();
    }, setErro, setAviso, "Pessoa cadastrada.", setEnviando)}>
      <h2 className="font-bold tracking-[-0.45px] text-[#344b65]">Novo colaborador</h2>
      <Campo rotulo="Nome completo"><Entrada value={formulario.fullName} onChange={(evento) => setFormulario({ ...formulario, fullName: evento.target.value })} /></Campo>
      <Campo rotulo="Telefone"><Entrada value={formulario.phone} onChange={(evento) => setFormulario({ ...formulario, phone: evento.target.value })} /></Campo>
      <Campo rotulo="Função"><Seletor valor={formulario.role} aoMudar={(valor) => setFormulario({ ...formulario, role: valor })} opcoes={Object.entries(roleLabels).filter(([funcao]) => funcao !== "REGISTRATION").map(([valor, rotulo]) => ({ valor, rotulo }))} /></Campo>
      <Campo rotulo="Turma, se for da sala"><Seletor valor={formulario.classroomId} aoMudar={(valor) => setFormulario({ ...formulario, classroomId: valor })} opcoes={[{ valor: "", rotulo: "Nenhuma" }, ...(turmas.dados?.map((turma) => ({ valor: String(turma.id), rotulo: String(turma.name) })) ?? [])]} /></Campo>
      <Campo rotulo="Equipe, se for de um setor"><Seletor valor={formulario.teamId} aoMudar={(valor) => setFormulario({ ...formulario, teamId: valor })} opcoes={[{ valor: "", rotulo: "Nenhuma" }, ...(equipes.dados?.map((equipe) => ({ valor: String(equipe.id), rotulo: String(equipe.name) })) ?? [])]} /></Campo>
      <Campo rotulo="Usuário, somente se esta função entra no sistema"><Entrada value={formulario.username} onChange={(evento) => setFormulario({ ...formulario, username: evento.target.value })} /></Campo>
      <Button type="submit" loading={enviando}>Cadastrar</Button>
    </form>}
    {senhaTemporaria && <Aviso>Senha temporária, mostrada só agora: {senhaTemporaria}. Informe à pessoa por um canal da organização. No próximo acesso, a troca é obrigatória.</Aviso>}
    {edicao.role === "COORDINATION" && <ul className="grid gap-2">{contas.dados?.map((conta) => <li key={String(conta.id)} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-card p-3"><span>{String(conta.name)} · {String(conta.username)}</span>{!edicao.readOnly && <Button variant="outline" onClick={() => redefinirSenha(conta.id).then((resultado) => setSenhaTemporaria(resultado.temporaryPassword)).catch((motivo) => setErro(mensagemDeErro(motivo)))}>Redefinir senha</Button>}</li>)}</ul>}
    {erro && <Alerta>{erro}</Alerta>}{aviso && <Aviso>{aviso}</Aviso>}
  </div>;
}
