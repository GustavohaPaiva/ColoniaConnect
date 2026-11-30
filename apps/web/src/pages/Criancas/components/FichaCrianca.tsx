import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import type { ViewerEdition } from "@colonia/shared";
import { Alerta } from "@/components/ui/Alerta";
import { Carregando } from "@/components/ui/Carregando";
import { formatarDataBrasileira } from "@/lib/datas";
import { nomesNivel, nomesSituacao, nomesTipo } from "@/lib/rotulos";
import { rotulosSituacao } from "../criancas.rotulos";
import type { CriancaDetalhe } from "../criancas.types";

function telefone(valor: string) {
  const digitos = valor.replace(/\D/g, "");
  if (digitos.length === 11) return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
  if (digitos.length === 10) return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  return valor;
}

export function FichaCrianca({ edicao, detalhe, carregando, erro, aoFechar }: {
  edicao: ViewerEdition;
  detalhe: CriancaDetalhe | null;
  carregando: boolean;
  erro: string;
  aoFechar: () => void;
}) {
  const tituloId = useId();
  const painel = useRef<HTMLElement>(null);
  const fecharRef = useRef(aoFechar);
  fecharRef.current = aoFechar;
  const matricula = detalhe?.history.find((item) => item.edition.id === edicao.id);
  const ocorrencias = detalhe?.history.flatMap((item) => item.occurrences.map((ocorrencia) => ({ ...ocorrencia, edicao: `${item.edition.name} ${item.edition.year}` }))) ?? [];

  useEffect(() => {
    painel.current?.querySelector<HTMLElement>("button")?.focus();
    const aoEscapar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") fecharRef.current();
    };
    document.addEventListener("keydown", aoEscapar);
    return () => document.removeEventListener("keydown", aoEscapar);
  }, []);

  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-[#162b4666]" onMouseDown={aoFechar}>
      <aside
        ref={painel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-[0_0_40px_#18324b22]"
        onMouseDown={(evento) => evento.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 border-b border-[#e8eef5] px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.08em] text-brand">FICHA</p>
            <h2 id={tituloId} className="mt-1 text-xl font-bold tracking-[-0.4px] text-[#344b65]">{detalhe?.fullName ?? "Criança"}</h2>
          </div>
          <button type="button" className="grid size-10 place-items-center rounded-2xl border border-border text-[#7389a2]" onClick={aoFechar} aria-label="Fechar ficha"><X aria-hidden className="size-4" /></button>
        </header>
        <div className="grid content-start gap-5 overflow-y-auto px-5 py-5">
          {carregando ? <Carregando rotulo="Carregando a ficha…" /> : null}
          {erro ? <Alerta>{erro}</Alerta> : null}
          {detalhe ? (
            <>
              <section className="grid gap-2 text-sm text-[#526780]">
                <h3 className="text-sm font-bold text-[#344b65]">Identificação</h3>
                <p>Nascimento {formatarDataBrasileira(detalhe.birthDate)}. {detalhe.age} anos em {formatarDataBrasileira(edicao.ageReferenceDate)}.</p>
                {detalhe.fatherName ? <p>Pai: {detalhe.fatherName}</p> : null}
                {detalhe.motherName ? <p>Mãe: {detalhe.motherName}</p> : null}
                {detalhe.address && (detalhe.address.street || detalhe.address.neighborhood || detalhe.address.number) ? (
                  <p>Endereço: {[detalhe.address.street, detalhe.address.number].filter(Boolean).join(", ")}{detalhe.address.neighborhood ? ` — ${detalhe.address.neighborhood}` : ""}</p>
                ) : null}
              </section>
              <section className="grid gap-2">
                <h3 className="text-sm font-bold text-[#344b65]">Matrícula nesta edição</h3>
                <p className="text-sm text-[#526780]">{matricula ? `${rotulosSituacao[matricula.status as keyof typeof rotulosSituacao] ?? nomesSituacao[matricula.status] ?? matricula.status}${matricula.classroom ? ` · ${matricula.classroom}` : ""}` : "Sem matrícula nesta edição."}</p>
              </section>
              <section className="grid gap-2">
                <h3 className="text-sm font-bold text-[#344b65]">Responsáveis</h3>
                {detalhe.guardians.length ? detalhe.guardians.map((responsavel) => (
                  <p key={responsavel.id} className="text-sm text-[#526780]">{responsavel.fullName} · {responsavel.relationship} · {telefone(responsavel.phone)}{responsavel.secondaryPhone ? ` · ${telefone(responsavel.secondaryPhone)}` : ""}</p>
                )) : <p className="text-sm text-muted-foreground">Nenhum responsável vinculado.</p>}
              </section>
              <section className="grid gap-2">
                <h3 className="text-sm font-bold text-[#344b65]">Cuidados e saúde</h3>
                {detalhe.restrictions.map((item) => <p key={item.id} className="text-sm text-[#526780]">{item.label}{item.notes ? ` — ${item.notes}` : ""}</p>)}
                {detalhe.medications.map((item) => <p key={item.id} className="text-sm text-[#526780]">{item.name}, dose {item.dose}, {item.period}, {item.schedule}. {item.instructions}</p>)}
                {detalhe.neuroatypical ? (
                  <p className="text-sm text-[#526780]">Condição neuroatípica: {detalhe.neuroCondition}{detalhe.neuroNotes ? ` — ${detalhe.neuroNotes}` : ""}</p>
                ) : detalhe.neuroatypical === false ? <p className="text-sm text-[#526780]">Sem condição neuroatípica informada.</p> : null}
                {!detalhe.restrictions.length && !detalhe.medications.length && detalhe.neuroatypical == null ? <p className="text-sm text-muted-foreground">Nenhuma restrição ou medicamento registrado.</p> : null}
              </section>
              <section className="grid gap-2">
                <h3 className="text-sm font-bold text-[#344b65]">Histórico</h3>
                {detalhe.history.length ? detalhe.history.map((item) => (
                  <p key={item.edition.id} className="rounded-2xl bg-secondary px-3 py-2 text-sm text-[#344b65]">
                    {item.edition.name} {item.edition.year} · {item.classroom ?? "Sem turma"} · {rotulosSituacao[item.status as keyof typeof rotulosSituacao] ?? nomesSituacao[item.status] ?? item.status}
                    {item.attendance.length ? ` · ${item.attendance.length} presenças` : ""}
                  </p>
                )) : <p className="text-sm text-muted-foreground">Nenhuma matrícula anterior.</p>}
              </section>
              <section className="grid gap-2">
                <h3 className="text-sm font-bold text-[#344b65]">Ocorrências</h3>
                {ocorrencias.length ? ocorrencias.map((item) => (
                  <article key={item.id} className="rounded-2xl border border-border px-3 py-2 text-sm">
                    <p className="font-semibold text-[#344b65]">{nomesTipo[item.type as keyof typeof nomesTipo] ?? item.type} · {nomesNivel[item.level as keyof typeof nomesNivel] ?? item.level} · {nomesSituacao[item.status] ?? item.status}</p>
                    <p className="mt-1 text-[#526780]">{item.description}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{item.edicao} · {formatarDataBrasileira(item.createdAt.slice(0, 10))}</p>
                  </article>
                )) : <p className="text-sm text-muted-foreground">Nenhuma ocorrência registrada.</p>}
              </section>
            </>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
