import { z } from "zod";

const idadeSchema = z.number("Informe a idade em anos inteiros.")
  .int("Informe a idade em anos inteiros.")
  .min(0, "A idade não pode ser negativa.")
  .max(25, "A idade máxima é 25 anos.");

export const classroomInputSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da turma.").max(80, "O nome da turma pode ter no máximo 80 caracteres."),
  minAge: idadeSchema,
  maxAge: idadeSchema,
  capacity: z.number("Informe a capacidade.").int("Informe a capacidade em número inteiro.").min(1, "A capacidade precisa ser de pelo menos 1 criança.").max(500, "A capacidade pode ter no máximo 500 crianças."),
}).strict().refine((value) => value.minAge <= value.maxAge, {
  message: "A idade mínima não pode ser maior que a idade máxima.",
  path: ["maxAge"],
});

export const teamInputSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da equipe.").max(80, "O nome da equipe pode ter no máximo 80 caracteres."),
}).strict();

export const activationSchema = z.object({
  active: z.boolean("Informe se o registro fica ativo."),
}).strict();

export type ClassroomInput = z.infer<typeof classroomInputSchema>;
export type TeamInput = z.infer<typeof teamInputSchema>;

/** Vagas ocupadas: matrícula confirmada ou reservada. A fila não ocupa vaga. */
export const occupyingEnrollmentStatuses = ["CONFIRMED", "RESERVED"] as const;

/** Matrícula ainda ligada à turma. Cancelada não impede a alteração da faixa. */
export const linkedEnrollmentStatuses = ["CONFIRMED", "RESERVED", "WAITLISTED"] as const;

export function rotuloFaixaIdade(minAge: number, maxAge: number) {
  if (minAge === maxAge) return minAge === 1 ? "1 ano" : `${minAge} anos`;
  return `${minAge} a ${maxAge} anos`;
}

/** Rótulo estável guardado em age_group. A decisão de matrícula continua em minAge e maxAge. */
export function ageGroupFromRange(minAge: number, maxAge: number) {
  return minAge === maxAge ? String(minAge) : `${minAge}-${maxAge}`;
}

export function ageRangesOverlap(left: { minAge: number; maxAge: number }, right: { minAge: number; maxAge: number }) {
  return left.minAge <= right.maxAge && right.minAge <= left.maxAge;
}

export function findOverlappingClassroom<T extends { id: string; name: string; minAge: number | null; maxAge: number | null; active: boolean }>(
  candidate: { id?: string; minAge: number; maxAge: number },
  classrooms: readonly T[],
) {
  return classrooms.find((room) => room.active
    && room.id !== candidate.id
    && room.minAge != null
    && room.maxAge != null
    && ageRangesOverlap(candidate, { minAge: room.minAge, maxAge: room.maxAge })) ?? null;
}

export function incompatibleAges(ages: readonly number[], minAge: number, maxAge: number) {
  return ages.filter((age) => age < minAge || age > maxAge);
}

export type FiveYearPlan =
  | { action: "skip"; reason: "nome" | "ja_ajustada" }
  | { action: "refuse"; reason: "matriculas_incompativeis"; ages: number[] }
  | { action: "update"; minAge: 5; maxAge: 5; ageGroup: "5" };

/** A faixa 5–5 vale só para a turma chamada "5 anos" quando as matrículas vigentes cabem nela. */
export function planFiveYearClassroom(input: {
  name: string;
  minAge: number | null;
  maxAge: number | null;
  ages: readonly number[];
}): FiveYearPlan {
  if (input.name.trim().toLocaleLowerCase("pt-BR") !== "5 anos") return { action: "skip", reason: "nome" };
  if (input.minAge === 5 && input.maxAge === 5) return { action: "skip", reason: "ja_ajustada" };
  const ages = input.ages.filter((age) => age < 5 || age > 5);
  if (ages.length) return { action: "refuse", reason: "matriculas_incompativeis", ages: [...ages] };
  return { action: "update", minAge: 5, maxAge: 5, ageGroup: "5" };
}

export function planFinanceTeamRemoval(counts: Readonly<Record<string, number>>) {
  const blocking = Object.entries(counts)
    .filter(([, total]) => total > 0)
    .map(([table, total]) => ({ table, total }));
  if (blocking.length) return { action: "keep" as const, blocking };
  return { action: "delete" as const };
}
