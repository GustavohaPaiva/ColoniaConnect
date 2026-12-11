import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { MapPin, Phone, UserRound } from "lucide-react";
import { volunteerProfileSchema, type VolunteerMatch } from "@colonia/shared";
import { Alerta } from "@/components/ui/Alerta";
import { Aviso } from "@/components/ui/Aviso";
import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/Campo";
import { Entrada } from "@/components/ui/Entrada";
import { SeletorData } from "@/components/ui/SeletorData";
import { formatarDataBrasileira, hojeIso } from "@/lib/datas";
import { mensagemDeErro } from "@/lib/erros";
import { gradeEndereco, gradeFormulario, mascaraTelefone } from "../voluntarios.apresentacao";
import { cadastrarVoluntario, conferirDuplicidade } from "../voluntarios.api";
import { formularioVazio, type FormularioVoluntario } from "../voluntarios.types";

function Secao({ icone, titulo, texto, children }: { icone: ReactNode; titulo: string; texto: string; children: ReactNode }) {
  return (
    <section className="rounded-[22px] border border-[#d7e6f4] bg-white p-4 shadow-[0_1px_2px_#18324b08] sm:p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#eaf3fc] text-brand">{icone}</span>
        <div>
          <h3 className="text-base font-bold tracking-[-0.2px] text-[#243b56]">{titulo}</h3>
          <p className="mt-0.5 text-sm leading-relaxed text-[#6d8298]">{texto}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export function ModalNovoVoluntario({ aoFechar, aoConcluir, aoUsarExistente }: {
  aoFechar: () => void;
  aoConcluir: () => void;
  aoUsarExistente: (id: string) => void;
}) {
  const tituloId = useId();
  const descricaoId = useId();
  const dialogo = useRef<HTMLDivElement>(null);
  const envio = useRef(false);
  const fecharRef = useRef<() => void>(() => undefined);
  const [formulario, setFormulario] = useState<FormularioVoluntario>(formularioVazio);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [correspondencias, setCorrespondencias] = useState<VolunteerMatch[]>([]);
  const [existenteId, setExistenteId] = useState("");
  const [confirmouNova, setConfirmouNova] = useState(false);
  const [confirmarDescarte, setConfirmarDescarte] = useState(false);
  const sujo = JSON.stringify(formulario) !== JSON.stringify(formularioVazio) || Boolean(existenteId || confirmouNova);

  useEffect(() => {
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogo.current?.querySelector<HTMLElement>("input, button")?.focus();
    const aoEscapar = (evento: globalThis.KeyboardEvent) => {
      if (evento.key !== "Escape" || evento.defaultPrevented) return;
      evento.preventDefault();
      fecharRef.current();
    };
    document.addEventListener("keydown", aoEscapar);
    return () => {
      document.removeEventListener("keydown", aoEscapar);
      anterior?.focus();
    };
  }, []);

  function alterar<K extends keyof FormularioVoluntario>(chave: K, valor: FormularioVoluntario[K]) {
    setFormulario((atual) => ({ ...atual, [chave]: valor }));
    setErros((atual) => ({ ...atual, [chave]: "" }));
    if (chave === "fullName" || chave === "phone") {
      setExistenteId("");
      setConfirmouNova(false);
      setCorrespondencias([]);
    }
  }

  function pedirFechar() {
    if (enviando) return;
    if (sujo && !confirmarDescarte) {
      setConfirmarDescarte(true);
      return;
    }
    aoFechar();
  }
  fecharRef.current = pedirFechar;

  function aoTeclar(evento: KeyboardEvent<HTMLDivElement>) {
    if (evento.key !== "Tab") return;
    const foco = dialogo.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), [href], [tabindex]:not([tabindex='-1'])");
    if (!foco?.length) return;
    const primeiro = foco[0];
    const ultimo = foco[foco.length - 1];
    if (evento.shiftKey && document.activeElement === primeiro) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && document.activeElement === ultimo) {
      evento.preventDefault();
      primeiro.focus();
    }
  }

  function corpo() {
    const emergencia = [formulario.emergencyName, formulario.emergencyRelationship, formulario.emergencyPhone].some((valor) => valor.trim());
    return {
      fullName: formulario.fullName,
      birthDate: formulario.birthDate || null,
      phone: formulario.phone || null,
      address: { street: formulario.street, neighborhood: formulario.neighborhood, number: formulario.number },
      emergency: emergencia ? { fullName: formulario.emergencyName, relationship: formulario.emergencyRelationship, phone: formulario.emergencyPhone } : null,
    };
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (envio.current) return;
    if (existenteId) {
      aoUsarExistente(existenteId);
      return;
    }
    const analisado = volunteerProfileSchema.safeParse(corpo());
    if (!analisado.success) {
      const campos: Record<string, string> = {};
      analisado.error.issues.forEach((issue) => {
        const caminho = issue.path.join(".");
        const chave = caminho === "address.street" ? "street"
          : caminho === "address.neighborhood" ? "neighborhood"
            : caminho === "address.number" ? "number"
              : caminho === "emergency.fullName" ? "emergencyName"
                : caminho === "emergency.relationship" ? "emergencyRelationship"
                  : caminho === "emergency.phone" ? "emergencyPhone"
                    : caminho;
        campos[chave] ??= issue.message;
      });
      setErros(campos);
      window.setTimeout(() => dialogo.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus(), 0);
      return;
    }
    if (correspondencias.length && !confirmouNova) {
      setAviso("Encontramos cadastros parecidos. Selecione a pessoa certa ou confirme que é um cadastro novo.");
      return;
    }
    envio.current = true;
    setEnviando(true);
    setErro("");
    try {
      if (!confirmouNova) {
        const previa = await conferirDuplicidade({ fullName: analisado.data.fullName, phone: analisado.data.phone });
        if (previa.matches.length) {
          setCorrespondencias(previa.matches);
          setAviso("Encontramos cadastros parecidos. Selecione a pessoa certa ou confirme que é um cadastro novo.");
          return;
        }
      }
      await cadastrarVoluntario(formulario);
      aoConcluir();
    } catch (motivo) {
      setErro(mensagemDeErro(motivo));
    } finally {
      envio.current = false;
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#162b4666] p-3 sm:items-center" onMouseDown={pedirFechar}>
      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        aria-describedby={descricaoId}
        className="flex max-h-[min(92dvh,52rem)] w-full max-w-3xl flex-col overflow-hidden rounded-[28px] border border-[#d5e6f6] bg-[#f4f8fc] text-foreground shadow-[0_24px_60px_#18324b33]"
        onMouseDown={(evento) => evento.stopPropagation()}
        onKeyDown={aoTeclar}
      >
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={salvar} noValidate>
          <header className="relative overflow-hidden border-b border-[#d7e6f5] bg-[linear-gradient(120deg,#eef6fd,#ffffff_72%)] px-5 py-5 sm:px-6">
            <p className="text-[11px] font-bold tracking-[0.16em] text-brand">NOVO VOLUNTÁRIO</p>
            <h2 id={tituloId} className="mt-1 text-xl font-bold tracking-[-0.4px] text-[#243b56] sm:text-2xl">Cadastrar voluntário</h2>
            <p id={descricaoId} className="mt-1 max-w-xl text-sm leading-relaxed text-[#5d738c]">O registro fica na pessoa. Função, equipe, turma e conta de acesso não são definidos aqui.</p>
          </header>
          <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
            <Secao icone={<UserRound size={18} aria-hidden />} titulo="Dados pessoais" texto="Nome, nascimento e telefone identificam a pessoa nas próximas edições.">
              <div className={gradeFormulario}>
                <Campo className="sm:col-span-2" rotulo="Nome completo" erro={erros.fullName}>
                  <Entrada required aria-required value={formulario.fullName} onChange={(evento) => alterar("fullName", evento.target.value)} autoComplete="name" />
                </Campo>
                <Campo rotulo="Data de nascimento" erro={erros.birthDate}>
                  <SeletorData valor={formulario.birthDate} aoMudar={(valor) => alterar("birthDate", valor)} maximo={hojeIso()} minimo="1900-01-01" limpar comecarEm="anos" rotuloAcessivel="Data de nascimento" />
                </Campo>
                <Campo rotulo="Telefone" erro={erros.phone}>
                  <Entrada value={formulario.phone} onChange={(evento) => alterar("phone", mascaraTelefone(evento.target.value))} inputMode="tel" autoComplete="tel" placeholder="(00) 00000-0000" />
                </Campo>
              </div>
            </Secao>
            <Secao icone={<MapPin size={18} aria-hidden />} titulo="Endereço" texto="Rua, número e bairro são opcionais e ficam só na ficha.">
              <div className={gradeEndereco}>
                <Campo rotulo="Rua" erro={erros.street}>
                  <Entrada value={formulario.street} onChange={(evento) => alterar("street", evento.target.value)} autoComplete="address-line1" />
                </Campo>
                <Campo rotulo="Número" erro={erros.number}>
                  <Entrada value={formulario.number} onChange={(evento) => alterar("number", evento.target.value)} />
                </Campo>
                <Campo rotulo="Bairro" erro={erros.neighborhood}>
                  <Entrada value={formulario.neighborhood} onChange={(evento) => alterar("neighborhood", evento.target.value)} />
                </Campo>
              </div>
            </Secao>
            <Secao icone={<Phone size={18} aria-hidden />} titulo="Contato de emergência" texto="Se informar um contato, preencha nome, parentesco e telefone.">
              <div className={gradeFormulario}>
                <Campo className="sm:col-span-2" rotulo="Nome" erro={erros.emergencyName}>
                  <Entrada value={formulario.emergencyName} onChange={(evento) => alterar("emergencyName", evento.target.value)} autoComplete="section-emergency name" />
                </Campo>
                <Campo rotulo="Parentesco" erro={erros.emergencyRelationship}>
                  <Entrada value={formulario.emergencyRelationship} onChange={(evento) => alterar("emergencyRelationship", evento.target.value)} />
                </Campo>
                <Campo rotulo="Telefone" erro={erros.emergencyPhone}>
                  <Entrada value={formulario.emergencyPhone} onChange={(evento) => alterar("emergencyPhone", mascaraTelefone(evento.target.value))} inputMode="tel" autoComplete="section-emergency tel" placeholder="(00) 00000-0000" />
                </Campo>
              </div>
            </Secao>
            {correspondencias.length > 0 ? (
              <section className="grid gap-3 rounded-[22px] border border-[#c5daf0] bg-white p-4" aria-label="Cadastros parecidos">
                <h3 className="text-sm font-bold text-[#243b56]">Cadastros parecidos</h3>
                <p className="text-sm leading-relaxed text-[#526780]">Um homônimo pode ser outra pessoa. Escolha o cadastro certo ou confirme que este é novo. O telefone não impede o registro.</p>
                {correspondencias.map((item) => (
                  <label key={item.id} className="grid cursor-pointer gap-1 rounded-xl border border-[#e3eef8] bg-[#f7fbfe] px-3 py-2 text-sm">
                    <span className="font-semibold text-[#243b56]">
                      <input className="mr-2 accent-[#287bcd]" type="radio" name="voluntario-existente" checked={existenteId === item.id} onChange={() => { setExistenteId(item.id); setConfirmouNova(false); }} />
                      {item.fullName}
                    </span>
                    <span className="text-[#526780]">{item.birthDate ? `Nascimento ${formatarDataBrasileira(item.birthDate)}. ` : ""}{item.reasons.join(" ")}</span>
                  </label>
                ))}
                <label className="text-sm font-semibold text-[#243b56]">
                  <input className="mr-2 accent-[#287bcd]" type="radio" name="voluntario-existente" checked={confirmouNova} onChange={() => { setConfirmouNova(true); setExistenteId(""); }} />
                  Nenhuma destas. Criar um cadastro novo.
                </label>
              </section>
            ) : null}
            {confirmarDescarte ? (
              <div role="alertdialog" aria-labelledby="descartar-voluntario" className="grid gap-3 rounded-[22px] border border-[#ead7a4] bg-[#fbf6ea] p-4">
                <h3 id="descartar-voluntario" className="text-sm font-bold text-[#243b56]">Descartar o cadastro em andamento?</h3>
                <p className="text-sm text-[#526780]">As informações preenchidas não serão salvas.</p>
                <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                  <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setConfirmarDescarte(false)}>Continuar editando</Button>
                  <Button type="button" variant="danger" className="w-full sm:w-auto" onClick={aoFechar}>Descartar</Button>
                </div>
              </div>
            ) : null}
            {erro || aviso ? <div className="grid gap-3">{erro ? <Alerta>{erro}</Alerta> : null}{aviso ? <Aviso>{aviso}</Aviso> : null}</div> : null}
          </div>
          <footer className="flex w-full flex-col-reverse gap-2 border-t border-[#e8eef5] bg-white px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={pedirFechar} disabled={enviando}>Cancelar</Button>
            <Button type="submit" className="w-full sm:w-auto" loading={enviando}>{existenteId ? "Abrir cadastro selecionado" : "Cadastrar voluntário"}</Button>
          </footer>
        </form>
      </div>
    </div>
  );
}
