import type { VolunteerNote } from "@colonia/shared";

const fuso = "America/Sao_Paulo";

export function horarioNota(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return "";
  return data.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: fuso,
  });
}

export function resumoNota(nota: VolunteerNote) {
  return {
    titulo: nota.title,
    autor: nota.author,
    horario: horarioNota(nota.createdAt),
    edicao: `${nota.edition.name} ${nota.edition.year}`,
  };
}

export function notasMaisRecentes(notas: readonly VolunteerNote[]) {
  return [...notas].sort((esquerda, direita) => direita.createdAt.localeCompare(esquerda.createdAt));
}

export function observacoesSeparadas(observacoes: readonly VolunteerNote[], ocorrencias: readonly VolunteerNote[]) {
  return observacoes.every((item) => item.kind === "OBSERVATION")
    && ocorrencias.every((item) => item.kind === "OCCURRENCE");
}
