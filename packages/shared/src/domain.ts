export const REFERENCE_EDITION_YEAR = 2027;
export const REFERENCE_EDITION_AGE_DATE = "2027-01-09";

/** Faixas do modelo antigo, usadas para conferir o encaixe de idade. Uma edição nova não recebe estas turmas. */
export const CLASSROOM_BANDS = [
  { ageGroup: "4-5", name: "4 e 5 anos", minAge: 4, maxAge: 5 },
  { ageGroup: "6", name: "6 anos", minAge: 6, maxAge: 6 },
  { ageGroup: "7", name: "7 anos", minAge: 7, maxAge: 7 },
  { ageGroup: "8", name: "8 anos", minAge: 8, maxAge: 8 },
  { ageGroup: "9", name: "9 anos", minAge: 9, maxAge: 9 },
  { ageGroup: "10", name: "10 anos", minAge: 10, maxAge: 10 },
  { ageGroup: "11", name: "11 anos", minAge: 11, maxAge: 11 },
  { ageGroup: "12", name: "12 anos", minAge: 12, maxAge: 12 },
  { ageGroup: "estagio", name: "Estágio", minAge: 13, maxAge: 15 },
] as const;

/** Nomes usados por demonstrações antigas. Uma edição nova não recebe esta lista, e Financeiro não é equipe. */
export const SECTOR_TEAMS = [
  { name: "Cozinha", role: "KITCHEN" },
  { name: "Compras", role: "PURCHASING" },
  { name: "Recreação", role: "RECREATION" },
] as const;

export const ACCESS_ROLES = ["COORDINATION", "CLASS_COORDINATOR", "KITCHEN", "PURCHASING", "RECREATION", "FINANCE"] as const;
const SECTOR_ROLES = ["KITCHEN", "PURCHASING", "RECREATION", "FINANCE"] as const;

export function parseIsoDate(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return value;
}

export function isoDate(value: Date): string {
  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, "0");
  const day = String(value.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function utcDate(value: string): Date {
  const parsed = parseIsoDate(value);
  if (!parsed) throw new Error("INVALID_DATE");
  const [year, month, day] = parsed.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function addDays(value: string, days: number): string {
  const date = utcDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return isoDate(date);
}

export function eachDate(start: string, end: string): string[] {
  const dates: string[] = [];
  let current = start;
  while (current <= end && dates.length < 60) {
    dates.push(current);
    current = addDays(current, 1);
  }
  return dates;
}

export function todayInSaoPaulo(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

export function ageOn(birthDate: string, referenceDate: string): number {
  const birth = parseIsoDate(birthDate);
  const reference = parseIsoDate(referenceDate);
  if (!birth || !reference) throw new Error("INVALID_DATE");
  const [birthYear, birthMonth, birthDay] = birth.split("-").map(Number);
  const [referenceYear, referenceMonth, referenceDay] = reference.split("-").map(Number);
  let age = referenceYear - birthYear;
  if (referenceMonth < birthMonth || (referenceMonth === birthMonth && referenceDay < birthDay)) age -= 1;
  return age;
}

export type ClassroomAgeRange = {
  id: string;
  name: string;
  minAge: number | null;
  maxAge: number | null;
};

export function ageFitsClassroom(age: number, classroom: { minAge: number | null; maxAge: number | null }) {
  const { minAge, maxAge } = classroom;
  return minAge != null && maxAge != null && Number.isInteger(minAge) && Number.isInteger(maxAge)
    && minAge <= maxAge && age >= minAge && age <= maxAge;
}

export type ClassroomAgeMatch<T extends ClassroomAgeRange> =
  | { ok: true; classroom: T }
  | { ok: false; reason: "none" | "conflict"; classrooms: T[] };

/** Uma turma cuja faixa inclui a idade, inclusive os limites. Faixa ausente não participa. Mais de uma turma impede a escolha. */
export function matchClassroomForAge<T extends ClassroomAgeRange>(classrooms: readonly T[], age: number): ClassroomAgeMatch<T> {
  const matches = classrooms.filter((classroom) => ageFitsClassroom(age, classroom));
  if (matches.length === 1) return { ok: true, classroom: matches[0]! };
  if (matches.length === 0) return { ok: false, reason: "none", classrooms: [] };
  return { ok: false, reason: "conflict", classrooms: matches };
}

export function classroomPlacementMessage(age: number, result: Extract<ClassroomAgeMatch<ClassroomAgeRange>, { ok: false }>) {
  const idade = `${age} ${age === 1 ? "ano" : "anos"}`;
  if (result.reason === "none") return `Não há turma para ${idade} na data da edição.`;
  const nomes = result.classrooms.map((classroom) => classroom.name).join(", ");
  return `Há mais de uma turma compatível com ${idade} na data da edição: ${nomes}. Ajuste as faixas antes de continuar.`;
}

export function assignClassroomForAge<T extends ClassroomAgeRange>(
  classrooms: readonly T[],
  age: number,
  allowedIds: "all" | readonly string[],
): { ok: true; classroom: T } | { ok: false; message: string } {
  const placed = matchClassroomForAge(classrooms, age);
  if (!placed.ok) return { ok: false, message: classroomPlacementMessage(age, placed) };
  if (allowedIds !== "all" && !allowedIds.includes(placed.classroom.id)) {
    return { ok: false, message: "A idade na data da edição não corresponde à sua abrangência." };
  }
  return placed;
}

export function classroomsByLabel<T extends { name: string; ageGroup: string }>(classrooms: readonly T[], label: string): T[] {
  const bruto = label.trim().toLowerCase();
  const texto = normalizeName(label);
  if (!bruto || !texto) return [];
  return classrooms.filter((classroom) => {
    const grupo = classroom.ageGroup.trim().toLowerCase();
    return grupo === bruto || normalizeName(classroom.ageGroup) === texto || normalizeName(classroom.name) === texto;
  });
}

export function addCalendarYears(value: string, years: number): string {
  const parsed = parseIsoDate(value);
  if (!parsed) throw new Error("INVALID_DATE");
  const [year, month, day] = parsed.split("-").map(Number);
  const targetYear = year + years;
  const lastDay = new Date(Date.UTC(targetYear, month, 0)).getUTCDate();
  return isoDate(new Date(Date.UTC(targetYear, month - 1, Math.min(day, lastDay))));
}

/** Inclusive birth-date window whose ageOn(reference) falls between minAge and maxAge. */
export function birthRangeForAges(referenceDate: string, minAge: number, maxAge: number) {
  if (!Number.isInteger(minAge) || !Number.isInteger(maxAge) || minAge > maxAge) throw new Error("INVALID_AGE_RANGE");
  return {
    from: addDays(addCalendarYears(referenceDate, -(maxAge + 1)), 1),
    to: addCalendarYears(referenceDate, -minAge),
  };
}

export function normalizeName(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

export function volunteerDuplicateReasons(
  input: { fullName: string; phone: string | null },
  existing: { fullName: string; phone: string | null },
): string[] {
  const sameName = normalizeName(input.fullName).length > 0 && normalizeName(input.fullName) === normalizeName(existing.fullName);
  const samePhone = Boolean(input.phone && existing.phone && input.phone === existing.phone);
  if (sameName && samePhone) return ["O nome completo e o telefone coincidem."];
  if (sameName) return ["O nome completo coincide."];
  if (samePhone) return ["O telefone coincide."];
  return [];
}

export function duplicateReasons(
  input: { fullName: string; birthDate: string; guardianNames: string[] },
  existing: { fullName: string; birthDate: string; guardianNames: string[] },
): string[] {
  const reasons: string[] = [];
  if (normalizeName(input.fullName) === normalizeName(existing.fullName) && input.birthDate === existing.birthDate) {
    reasons.push("O nome completo e a data de nascimento coincidem.");
  }
  const guardians = input.guardianNames.map(normalizeName).filter((name) => name.length > 0);
  const otherGuardians = existing.guardianNames.map(normalizeName);
  if (guardians.some((name) => otherGuardians.includes(name))) {
    reasons.push("Há um responsável em comum.");
  }
  return reasons;
}

export function orderedWaitlist<T extends { id: string; registeredAt: string; status: string }>(rows: T[]): T[] {
  return rows.filter((row) => row.status === "WAITLISTED").slice().sort((a, b) =>
    a.registeredAt.localeCompare(b.registeredAt) || a.id.localeCompare(b.id));
}

export function toCents(amount: string): number {
  const negative = amount.startsWith("-");
  const [whole, fraction = "0"] = amount.replace("-", "").split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2));
  return negative ? -cents : cents;
}

export function fromCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(cents);
  return `${sign}${Math.trunc(absolute / 100)}.${String(absolute % 100).padStart(2, "0")}`;
}

export function ledgerBalance(entries: Array<{ direction: "IN" | "OUT"; amount: string }>): string {
  const cents = entries.reduce((total, entry) => total + (entry.direction === "IN" ? 1 : -1) * toCents(entry.amount), 0);
  return fromCents(cents);
}

export type ActivityView = {
  id: string;
  origin: "GENERAL" | "LOCAL";
  date: string;
  startTime: string;
  endTime: string;
  wholeEdition: boolean;
  teamId: string | null;
  classroomIds: string[];
  title: string;
  createdById: string;
};

export function timesOverlap(startA: string, endA: string, startB: string, endB: string) {
  return startA < endB && startB < endA;
}

export function audiencesOverlap(left: ActivityView, right: ActivityView) {
  if (left.date !== right.date || !timesOverlap(left.startTime, left.endTime, right.startTime, right.endTime)) return false;
  if (left.wholeEdition || right.wholeEdition) return true;
  if (left.classroomIds.some((id) => right.classroomIds.includes(id))) return true;
  return Boolean(left.teamId && right.teamId && left.teamId === right.teamId);
}

export type ScheduleDecision = {
  type: "blocked" | "ok";
  conflicts: ActivityView[];
  localSignals: ActivityView[];
  overshadowed: ActivityView[];
  generalSignals: ActivityView[];
};

export function scheduleDecision(existing: ActivityView[], incoming: ActivityView): ScheduleDecision {
  const overlaps = existing.filter((item) => item.id !== incoming.id && audiencesOverlap(item, incoming));
  if (incoming.origin === "LOCAL") {
    const conflicts = overlaps.filter((item) => item.origin === "GENERAL");
    if (conflicts.length) return { type: "blocked", conflicts, localSignals: [], overshadowed: [], generalSignals: [] };
    return { type: "ok", conflicts: [], localSignals: overlaps.filter((item) => item.origin === "LOCAL"), overshadowed: [], generalSignals: [] };
  }
  return {
    type: "ok",
    conflicts: [],
    localSignals: [],
    overshadowed: overlaps.filter((item) => item.origin === "LOCAL"),
    generalSignals: overlaps.filter((item) => item.origin === "GENERAL"),
  };
}

export function taskStartsPending(input: {
  creatorRole: string;
  creatorTeamId: string | null;
  creatorClassroomId: string | null;
  creatorTeamIds?: readonly string[];
  creatorClassroomIds?: readonly string[];
  targetTeamId: string | null;
  targetClassroomId: string | null;
}) {
  if (input.creatorRole === "COORDINATION") return false;
  const classrooms = new Set<string>(input.creatorClassroomIds ?? []);
  const teams = new Set<string>(input.creatorTeamIds ?? []);
  if (input.creatorClassroomId) classrooms.add(input.creatorClassroomId);
  if (input.creatorTeamId) teams.add(input.creatorTeamId);
  const sameClass = Boolean(input.targetClassroomId && classrooms.has(input.targetClassroomId) && !input.targetTeamId);
  const sameTeam = Boolean(input.targetTeamId && teams.has(input.targetTeamId) && !input.targetClassroomId);
  return !sameClass && !sameTeam;
}

export function executesTask(
  actor: { role: string; teamId: string | null; classroomId: string | null },
  task: { targetTeamId: string | null; targetClassroomId: string | null },
) {
  if (actor.role === "COORDINATION") return true;
  if (task.targetClassroomId && actor.role === "CLASS_COORDINATOR" && actor.classroomId === task.targetClassroomId) return true;
  return Boolean(task.targetTeamId && actor.teamId === task.targetTeamId && (SECTOR_ROLES as readonly string[]).includes(actor.role));
}

export function canCancelTask(actor: { userId: string; role: string }, task: { createdById: string }) {
  return actor.role === "COORDINATION" || actor.userId === task.createdById;
}

export type KitchenRestriction = { key: string; label: string; notes: string | null };
export type KitchenChild = { id: string; name: string; classroom: string; present: boolean; restrictions: KitchenRestriction[] };

export function kitchenView(children: KitchenChild[]) {
  const present = children.filter((child) => child.present);
  const cards = present.filter((child) => child.restrictions.length > 0);
  const groups = new Map<string, { label: string; ids: Set<string> }>();
  for (const child of cards) {
    for (const restriction of child.restrictions) {
      const group = groups.get(restriction.key) ?? { label: restriction.label, ids: new Set<string>() };
      group.ids.add(child.id);
      groups.set(restriction.key, group);
    }
  }
  const byClass = new Map<string, KitchenChild[]>();
  for (const child of cards) {
    byClass.set(child.classroom, [...(byClass.get(child.classroom) ?? []), child]);
  }
  return {
    summary: [...groups.entries()].map(([key, group]) => ({ key, label: group.label, children: group.ids.size })),
    distinctChildren: cards.length,
    classrooms: [...byClass.entries()].map(([name, items]) => ({ name, cards: items })),
  };
}

export function defaultOperationalDay(startDate: string, endDate: string, today = todayInSaoPaulo()) {
  if (today < startDate) return startDate;
  if (today > endDate) return endDate;
  return today;
}

/** Sábado (6) ou domingo (0) em calendário UTC, sem deslocamento de fuso. */
export function isWeekendDate(value: string) {
  const parsed = parseIsoDate(value);
  if (!parsed) return false;
  const weekday = utcDate(parsed).getUTCDay();
  return weekday === 0 || weekday === 6;
}

export type EditionDayKind = "preparatory" | "operational";

/** Segunda a sexta: preparação. Sábado e domingo: operação. A data civil ISO não depende do fuso. */
export function editionDayKind(value: string): EditionDayKind | null {
  const parsed = parseIsoDate(value);
  if (!parsed) return null;
  return isWeekendDate(parsed) ? "operational" : "preparatory";
}

export function isPreparatoryDate(value: string) {
  return editionDayKind(value) === "preparatory";
}

export function isOperationalDate(value: string) {
  return editionDayKind(value) === "operational";
}

export function operationalEditionDays(days: readonly string[]) {
  return sortedUniqueDates(days).filter(isOperationalDate);
}

export function preparatoryEditionDays(days: readonly string[]) {
  return sortedUniqueDates(days).filter(isPreparatoryDate);
}

export function selectOperationalEditionDay(days: readonly string[], today = todayInSaoPaulo()) {
  return selectOperationalDay(operationalEditionDays(days), today);
}

/** Dia dos módulos operacionais. Um dia preparatório do painel não entra nessa lista. */
export function operationalDayForModules(days: readonly string[], current: string, today = todayInSaoPaulo()) {
  const operational = operationalEditionDays(days);
  if (operational.includes(current)) return current;
  return selectOperationalDay(operational, today);
}

export function dateYear(value: string) {
  const parsed = parseIsoDate(value);
  if (!parsed) return null;
  return Number(parsed.slice(0, 4));
}

export function sortedUniqueDates(values: readonly string[]) {
  return [...new Set(values.filter((value) => parseIsoDate(value)))].sort();
}

export function selectOperationalDay(days: readonly string[], today = todayInSaoPaulo()) {
  const ordered = sortedUniqueDates(days);
  if (!ordered.length) return "";
  if (ordered.includes(today)) return today;
  return ordered.find((day) => day > today) ?? ordered[ordered.length - 1]!;
}

export function defaultAgeReferenceDate(year: number) {
  if (year === REFERENCE_EDITION_YEAR) return REFERENCE_EDITION_AGE_DATE;
  return `${year}-01-09`;
}
