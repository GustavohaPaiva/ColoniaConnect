import { z } from "zod";
import type { PermissionGrant } from "./permissions.js";
export * from "./domain.js";
export * from "./permissions.js";
export * from "./participation.js";
export * from "./organizacao.js";
export * from "./distribuicao.js";
export * from "./copia-permissoes.js";
import { defaultAgeReferenceDate, normalizeName, parseIsoDate, todayInSaoPaulo } from "./domain.js";

export const usernameSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,64}$/,
  "O usuário deve ter de 3 a 64 caracteres, sem acento, usando letras, números, ponto, hífen ou sublinhado.");
export const newPasswordSchema = z.string().min(15, "A senha precisa ter pelo menos 15 caracteres.").max(128, "A senha pode ter no máximo 128 caracteres.");
export const loginSchema = z.object({
  username: usernameSchema,
  password: z.string().min(1, "Informe a senha.").max(128),
});
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Informe a senha atual.").max(128),
  newPassword: newPasswordSchema,
}).refine((values) => values.currentPassword !== values.newPassword, { message: "A nova senha precisa ser diferente da senha atual." });

export const isoDateSchema = z.string().refine((value) => parseIsoDate(value) !== null, "Informe uma data válida.");
export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Informe o horário no formato HH:MM.");
export const moneySchema = z.string().regex(/^\d{1,8}\.\d{2}$/, "Informe o valor com duas casas decimais, por exemplo 10.50.")
  .refine((value) => value !== "0.00", "Informe um valor maior que zero.");
export const phoneSchema = z.string().trim().max(20).transform((value) => value.replace(/\D/g, ""))
  .pipe(z.string().regex(/^\d{10,11}$/, "Informe o telefone com DDD, usando 10 ou 11 dígitos."));
export const optionalPhoneSchema = z.preprocess(
  (value) => value == null || (typeof value === "string" && value.trim() === "") ? undefined : value,
  phoneSchema.optional(),
).transform((value) => value ?? null);
export const personNameSchema = z.string().trim().min(5, "Informe o nome completo.").max(160)
  .refine((value) => value.split(/\s+/).length >= 2, "Informe o nome e o sobrenome.");

export const roleLabels: Record<string, string> = {
  COORDINATION: "Coordenação geral",
  CLASS_COORDINATOR: "Coordenador de turma",
  KITCHEN: "Responsável pela cozinha",
  PURCHASING: "Responsável por compras",
  RECREATION: "Responsável pela recreação",
  FINANCE: "Responsável pelo financeiro",
  MONITOR: "Monitor",
  REGISTRATION: "Matrículas (sem acesso operacional)",
  OPERATIONAL: "Acesso da edição",
};

export type ViewerEdition = {
  id: string;
  name: string;
  year: number;
  role: string;
  status: "DRAFT" | "ACTIVE" | "CLOSED";
  readOnly: boolean;
  classroomId: string | null;
  teamId: string | null;
  classroomName: string | null;
  teamName: string | null;
  ageReferenceDate: string;
  startDate: string;
  endDate: string;
  operatingDays: string[];
  permissions: PermissionGrant[];
};

export type Viewer = {
  name: string;
  username: string;
  mustChangePassword: boolean;
  /** Coordenação geral da conta. Independente do acesso operacional de cada edição. */
  generalCoordination: boolean;
  editions: ViewerEdition[];
};

export type EnrollmentPage = {
  items: Array<{
    id: string;
    status: "WAITLISTED" | "RESERVED" | "CONFIRMED" | "CANCELLED";
    registeredAt: string;
    child: { fullName: string };
    classroom: { name: string } | null;
  }>;
  nextCursor: string | null;
};

export const EDITION_YEAR_MIN = 2000;
export const EDITION_YEAR_MAX = 2100;
export const EDITION_DEFAULT_NAME = "Colônia de Férias";

const editionYearSchema = z.number("Informe o ano da edição.")
  .int("Informe um ano inteiro.")
  .min(EDITION_YEAR_MIN, "O ano precisa estar entre 2000 e 2100.")
  .max(EDITION_YEAR_MAX, "O ano precisa estar entre 2000 e 2100.");

export const editionNameSchema = z.string().trim()
  .min(3, "Informe o nome da edição.")
  .max(120, "O nome pode ter até 120 caracteres.");

/** Ano obrigatório. O nome, quando omitido, continua sendo Colônia de Férias. */
export const editionCreateSchema = z.object({
  year: editionYearSchema,
  name: editionNameSchema.optional(),
}).strict();

export function buildEditionDraft(year: number, name?: string) {
  const parsed = editionCreateSchema.parse(name === undefined ? { year } : { year, name });
  return {
    name: parsed.name ?? EDITION_DEFAULT_NAME,
    year: parsed.year,
    startDate: `${parsed.year}-01-01`,
    endDate: `${parsed.year}-12-31`,
    ageReferenceDate: defaultAgeReferenceDate(parsed.year),
  };
}

export const operatingDaysSchema = z.object({
  dates: z.array(isoDateSchema).max(120),
}).strict();

const optionalProfileText = (max: number, message: string) => z.string().trim().max(max, message).optional().transform((value) => value ? value : null);

export const childAddressSchema = z.object({
  street: optionalProfileText(160, "A rua pode ter até 160 caracteres."),
  neighborhood: optionalProfileText(120, "O bairro pode ter até 120 caracteres."),
  number: optionalProfileText(20, "O número pode ter até 20 caracteres."),
}).strict();

export const neuroInputSchema = z.object({
  neuroatypical: z.boolean(),
  condition: z.string().trim().max(160, "A condição pode ter até 160 caracteres.").nullish(),
  notes: z.string().trim().max(300, "As observações podem ter até 300 caracteres.").nullish(),
}).strict().refine((value) => !value.neuroatypical || (value.condition?.trim().length ?? 0) >= 2, {
  message: "Informe a condição.",
  path: ["condition"],
}).refine((value) => value.neuroatypical || !(value.condition?.trim() || value.notes?.trim()), {
  message: "A condição só é gravada quando a resposta é sim.",
  path: ["condition"],
}).transform((value) => ({
  neuroatypical: value.neuroatypical,
  neuroCondition: value.neuroatypical ? value.condition?.trim() || null : null,
  neuroNotes: value.neuroatypical ? value.notes?.trim() || null : null,
}));

export const childInputSchema = z.object({
  existingChildId: z.uuid().optional(),
  fullName: personNameSchema,
  birthDate: isoDateSchema,
  address: childAddressSchema.optional(),
  neuro: neuroInputSchema.optional(),
  guardian: z.object({
    fullName: personNameSchema,
    relationship: z.string().trim().min(2, "Informe o parentesco.").max(40),
    phone: phoneSchema,
    secondaryPhone: optionalPhoneSchema.optional(),
  }),
}).strict();

export const childPreviewSchema = z.object({
  fullName: personNameSchema,
  birthDate: isoDateSchema,
  guardianNames: z.array(personNameSchema).max(6).default([]),
}).strict();

export const childRegistrySorts = ["name_asc", "name_desc", "age_asc", "age_desc", "registered_asc", "registered_desc"] as const;
export const childRegistryStatuses = ["NONE", "WAITLISTED", "RESERVED", "CONFIRMED", "CANCELLED"] as const;
const optionalRegistryAge = z.preprocess(
  (value) => value === "" || value === undefined || value === null ? undefined : value,
  z.coerce.number().int().min(0).max(120).optional(),
);

export const childRegistryQuerySchema = z.object({
  q: z.string().trim().max(160).optional().transform((value) => {
    if (!value) return undefined;
    const collapsed = value.replace(/\s+/g, " ");
    return collapsed.length ? collapsed : undefined;
  }),
  status: z.enum(childRegistryStatuses).optional(),
  ageMin: optionalRegistryAge,
  ageMax: optionalRegistryAge,
  ageGroup: z.preprocess(
    (value) => value === "" || value === undefined || value === null ? undefined : value,
    z.string().trim().min(1).max(40).optional(),
  ),
  classroomId: z.uuid().optional(),
  history: z.enum(["prior", "first"]).optional(),
  sort: z.enum(childRegistrySorts).default("name_asc"),
  limit: z.preprocess(
    (value) => value === "" || value === undefined || value === null ? undefined : value,
    z.coerce.number().int().min(1).max(50).default(25),
  ),
  cursor: z.string().trim().min(1).max(800).optional(),
}).strict().refine((value) => value.ageMin == null || value.ageMax == null || value.ageMin <= value.ageMax, {
  message: "A idade mínima não pode ser maior que a máxima.",
});

export type ChildRegistryQuery = z.infer<typeof childRegistryQuerySchema>;

export type ChildRegistryItem = {
  childId: string;
  fullName: string;
  birthDate: string;
  age: number;
  enrollment: null | {
    id: string;
    status: "WAITLISTED" | "RESERVED" | "CONFIRMED" | "CANCELLED";
    registeredAt: string;
    classroom: null | { id: string; name: string };
  };
  hasPriorConfirmedParticipation: boolean;
  hasPriorEnrollment: boolean;
  firstRegisteredAt: string | null;
};

export type ChildRegistryPage = {
  items: ChildRegistryItem[];
  nextCursor: string | null;
  total: number;
};

export const medicationSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2, "Informe o nome do medicamento.").max(120),
  dose: z.string().trim().min(1, "Informe a dose.").max(80),
  period: z.string().trim().min(1, "Informe o período de uso.").max(120),
  schedule: z.string().trim().min(1, "Informe os horários.").max(120),
  instructions: z.string().trim().min(1, "Informe as orientações do responsável.").max(500),
  removed: z.boolean().optional(),
}).strict();

export const restrictionInputSchema = z.object({
  id: z.uuid().optional(),
  termId: z.uuid().nullable().optional(),
  scope: z.enum(["DIETARY", "FOOD_ALLERGY", "OTHER_ALLERGY"]),
  originalText: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
  removed: z.boolean().optional(),
}).strict().refine((value) => Boolean(value.termId) || Boolean(value.originalText?.trim()), {
  message: "Selecione uma restrição do catálogo ou descreva em Outros.",
});

export const termSchema = z.object({
  label: z.string().trim().min(2, "Informe o nome da restrição.").max(80),
  scope: z.enum(["DIETARY", "FOOD_ALLERGY", "OTHER_ALLERGY"]),
}).strict();

export const assistSchema = z.object({
  text: z.string().trim().min(2).max(80),
  scope: z.enum(["DIETARY", "FOOD_ALLERGY", "OTHER_ALLERGY"]),
}).strict();

export const volunteerSchema = z.object({
  fullName: personNameSchema,
  phone: z.string().trim().max(20).optional(),
  role: z.enum(["COORDINATION", "CLASS_COORDINATOR", "KITCHEN", "PURCHASING", "RECREATION", "FINANCE", "MONITOR"]).optional(),
  teamId: z.uuid().nullable().optional(),
  classroomId: z.uuid().nullable().optional(),
  username: usernameSchema.optional(),
}).strict();

const optionalBirthDate = z.preprocess(
  (value) => value == null || (typeof value === "string" && value.trim() === "") ? null : value,
  isoDateSchema.nullable(),
);

const volunteerEmergencySchema = z.object({
  fullName: personNameSchema,
  relationship: z.string().trim().min(2, "Informe o parentesco.").max(40),
  phone: phoneSchema,
}).strict();

export const volunteerProfileSchema = z.object({
  fullName: personNameSchema,
  birthDate: optionalBirthDate.optional(),
  phone: optionalPhoneSchema,
  address: childAddressSchema.optional(),
  emergency: volunteerEmergencySchema.nullish(),
}).strict().refine((value) => !value.birthDate || value.birthDate <= todayInSaoPaulo(), {
  message: "A data de nascimento não pode ser futura.",
  path: ["birthDate"],
}).refine((value) => !value.birthDate || value.birthDate >= "1900-01-01", {
  message: "Confira a data de nascimento.",
  path: ["birthDate"],
});

export const volunteerPreviewSchema = z.object({
  fullName: personNameSchema,
  phone: optionalPhoneSchema,
}).strict();

export const volunteerRoles = ["COORDINATION", "REGISTRATION", "CLASS_COORDINATOR", "RECREATION", "KITCHEN", "PURCHASING", "FINANCE", "MONITOR"] as const;
export const volunteerRegistrySorts = ["name_asc", "name_desc", "birth_asc", "birth_desc", "created_asc", "created_desc"] as const;
export const volunteerRegistryStatuses = ["ACTIVE", "INACTIVE", "NONE"] as const;

export const volunteerRegistryQuerySchema = z.object({
  editionId: z.uuid(),
  q: z.string().trim().max(160).optional().transform((value) => {
    if (!value) return undefined;
    const collapsed = value.replace(/\s+/g, " ");
    return collapsed.length ? collapsed : undefined;
  }),
  role: z.enum(volunteerRoles).optional(),
  teamId: z.uuid().optional(),
  status: z.enum(volunteerRegistryStatuses).optional(),
  history: z.enum(["prior", "first"]).optional(),
  sort: z.enum(volunteerRegistrySorts).default("name_asc"),
  limit: z.preprocess(
    (value) => value === "" || value === undefined || value === null ? undefined : value,
    z.coerce.number().int().min(1).max(50).default(25),
  ),
  cursor: z.string().trim().min(1).max(800).optional(),
}).strict();

export type VolunteerRegistryQuery = z.infer<typeof volunteerRegistryQuerySchema>;

export type VolunteerRegistryItem = {
  volunteerId: string;
  fullName: string;
  participation: null | {
    role: string;
    active: boolean;
    teamName: string | null;
    classroomName: string | null;
    several?: boolean;
  };
  hasPriorParticipation: boolean;
};

export type VolunteerRegistryPage = {
  items: VolunteerRegistryItem[];
  nextCursor: string | null;
  total: number;
};

export type VolunteerMatch = {
  id: string;
  fullName: string;
  birthDate: string | null;
  reasons: string[];
};

export type VolunteerDetail = {
  id: string;
  fullName: string;
  birthDate: string | null;
  phone: string | null;
  address: { street: string | null; neighborhood: string | null; number: string | null };
  emergency: null | { fullName: string; relationship: string; phone: string };
  createdAt: string | null;
  participations: Array<{
    edition: { id: string; name: string; year: number; status: "DRAFT" | "ACTIVE" | "CLOSED" };
    role: string;
    active: boolean;
    teamName: string | null;
    classroomName: string | null;
  }>;
};

const optionalNotes = z.union([
  z.string().trim().max(500, "A descrição pode ter no máximo 500 caracteres."),
  z.literal(""),
  z.null(),
]).optional();

const requiredEndTime = z.unknown().transform((value, ctx): string => {
  const texto = typeof value === "string" ? value.trim() : "";
  if (!texto) {
    ctx.addIssue("Informe o horário de término.");
    return z.NEVER;
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(texto)) {
    ctx.addIssue("Informe o horário no formato HH:MM.");
    return z.NEVER;
  }
  return texto;
});

function endAfterStart(value: { startTime: string; endTime: string }) {
  return value.startTime < value.endTime;
}

export const activityUpdateSchema = z.object({
  title: z.string().trim().min(3, "Informe o nome da atividade.").max(120),
  date: isoDateSchema,
  startTime: timeSchema,
  endTime: requiredEndTime,
  notes: optionalNotes,
}).strict().refine(endAfterStart, { message: "O horário final precisa ser depois do inicial.", path: ["endTime"] });

export const activitySchema = activityUpdateSchema.safeExtend({
  wholeEdition: z.boolean().optional(),
  classroomIds: z.array(z.uuid()).max(20).optional(),
});

export const taskSchema = z.object({
  title: z.string().trim().min(3, "Informe a tarefa.").max(140),
  details: z.string().trim().min(3, "Descreva a tarefa.").max(2000),
  targetTeamId: z.uuid().nullable().optional(),
  targetClassroomId: z.uuid().nullable().optional(),
  assigneeVolunteerId: z.uuid().nullable().optional(),
}).strict().refine((value) => Number(Boolean(value.targetTeamId)) + Number(Boolean(value.targetClassroomId)) === 1, {
  message: "Escolha uma turma ou uma equipe como destino.",
});

export const diaryKinds = ["ACTIVITY", "OBSERVATION", "HAPPENING"] as const;
export type DiaryKind = (typeof diaryKinds)[number];
export const diaryRevisionActions = ["CREATED", "EDITED", "WITHDRAWN"] as const;
export type DiaryRevisionAction = (typeof diaryRevisionActions)[number];

export const diaryEntrySchema = z.object({
  date: isoDateSchema,
  kind: z.enum(diaryKinds),
  title: z.string().trim().min(1, "Escreva o relato.").max(140, "A primeira linha pode ter até 140 caracteres."),
  body: z.string().trim().min(1, "Escreva o relato.").max(2000, "O relato pode ter até 2000 caracteres."),
}).strict();

export const diaryEntryUpdateSchema = diaryEntrySchema.omit({ date: true }).strict();

export const occurrenceSchema = z.object({
  enrollmentId: z.uuid(),
  type: z.enum(["BEHAVIOR", "HEALTH", "ACCIDENT", "CONFLICT", "LOST_ITEM", "OTHER"]),
  level: z.enum(["GREEN", "YELLOW", "ORANGE", "RED"]),
  alertCoordination: z.boolean(),
  description: z.string().trim().min(5, "Descreva a ocorrência.").max(2000),
}).strict();

export const volunteerNoteKinds = ["OBSERVATION", "OCCURRENCE"] as const;
export type VolunteerNoteKind = (typeof volunteerNoteKinds)[number];

export const volunteerNoteSchema = z.object({
  title: z.string().trim().min(3, "Informe o título.").max(140, "O título pode ter até 140 caracteres."),
  description: z.string().trim().min(5, "Descreva o registro.").max(2000, "A descrição pode ter até 2000 caracteres."),
}).strict();

export type VolunteerNote = {
  id: string;
  kind: VolunteerNoteKind;
  title: string;
  description: string;
  author: string;
  createdAt: string;
  edition: { id: string; name: string; year: number };
};

export type VolunteerNotePage = {
  items: VolunteerNote[];
};

export type VolunteerDeletionPreview = {
  allowed: boolean;
  reasons: string[];
};

export const ledgerSchema = z.object({
  direction: z.enum(["IN", "OUT"]),
  amount: moneySchema,
  description: z.string().trim().min(3, "Descreva a movimentação.").max(200),
  occurredOn: isoDateSchema,
  category: z.string().trim().min(2, "Informe a categoria.").max(60),
}).strict();

export const purchaseSchema = z.object({
  description: z.string().trim().min(3, "Descreva a compra.").max(200),
  amount: moneySchema,
  occurredOn: isoDateSchema,
  notes: z.string().trim().max(500).optional(),
  receiptName: z.string().trim().max(120).optional(),
  receiptBase64: z.string().max(2_800_000).optional(),
}).strict();

export const sponsorSchema = z.object({
  name: personNameSchema.or(z.string().trim().min(2).max(160)),
  contact: z.string().trim().max(160).optional(),
  promisedSupport: z.string().trim().min(2, "Descreva o apoio prometido.").max(500),
  delivery: z.string().trim().max(300).optional(),
  counterpart: z.string().trim().max(300).optional(),
  logoName: z.string().trim().max(120).optional(),
  logoBase64: z.string().max(2_800_000).optional(),
}).strict();

export const menuSchema = z.object({
  breakfast: z.string().trim().min(2, "Informe o café da manhã.").max(300),
  lunch: z.string().trim().min(2, "Informe o almoço.").max(300),
  afternoonSnack: z.string().trim().min(2, "Informe o café da tarde.").max(300),
}).strict();

export const marksSchema = z.object({
  date: isoDateSchema,
  marks: z.array(z.object({
    enrollmentId: z.uuid().optional(),
    volunteerId: z.uuid().optional(),
    status: z.enum(["PRESENT", "ABSENT"]),
  }).strict()).max(200),
}).strict();

export const visitorSchema = z.object({
  date: isoDateSchema,
  count: z.number().int().min(0).max(500),
}).strict();

export const reopenSchema = z.object({
  date: isoDateSchema,
  justification: z.string().trim().min(10, "Informe a justificativa da reabertura.").max(500),
}).strict();

export const closeEditionSchema = z.object({
  confirmation: z.literal("ENCERRAR", { error: "Digite ENCERRAR para confirmar o encerramento." }),
}).strict();

export const presentationKinds = ["MUSIC", "THEATER", "PRAYER"] as const;
export const prayerMoments = ["OPENING", "BREAKFAST", "LUNCH", "AFTERNOON_SNACK"] as const;
export type PresentationKind = (typeof presentationKinds)[number];
export type PrayerMoment = (typeof prayerMoments)[number];

export const presentationKindLabels: Record<PresentationKind, string> = {
  MUSIC: "Música",
  THEATER: "Teatro",
  PRAYER: "Orações",
};

export const prayerMomentLabels: Record<PrayerMoment, string> = {
  OPENING: "Oração inicial",
  BREAKFAST: "Café da manhã",
  LUNCH: "Almoço",
  AFTERNOON_SNACK: "Café da tarde",
};

export const prayerMomentOrder: Record<PrayerMoment, number> = {
  OPENING: 0,
  BREAKFAST: 1,
  LUNCH: 2,
  AFTERNOON_SNACK: 3,
};

export const presentationKindFromCsv = {
  musica: "MUSIC",
  teatro: "THEATER",
  oracao: "PRAYER",
} as const satisfies Record<string, PresentationKind>;

export const prayerMomentFromCsv = {
  oracao_inicial: "OPENING",
  cafe_da_manha: "BREAKFAST",
  almoco: "LUNCH",
  cafe_da_tarde: "AFTERNOON_SNACK",
} as const satisfies Record<string, PrayerMoment>;

const optionalAssignmentId = z.preprocess(
  (value) => value == null || value === "" ? null : value,
  z.uuid().nullable(),
);

const optionalFreeResponsible = z.preprocess(
  (value) => {
    if (value == null) return null;
    if (typeof value !== "string") return value;
    const texto = value.trim();
    return texto.length ? texto : null;
  },
  z.string().max(160, "O nome pode ter até 160 caracteres.").nullable(),
);

const presentationAssignmentDraft = z.object({
  date: isoDateSchema,
  kind: z.enum(presentationKinds),
  prayerMoment: z.enum(prayerMoments).nullish(),
  classroomId: optionalAssignmentId,
  freeResponsible: optionalFreeResponsible,
}).strict();

export type PresentationAssignmentInput = {
  date: string;
  kind: PresentationKind;
  prayerMoment: PrayerMoment | null;
  classroomId: string | null;
  freeResponsible: string | null;
};

function rejeitarAtribuicao(ctx: { addIssue: (issue: { code: "custom"; message: string; path: string[] }) => void }, message: string, path: string) {
  ctx.addIssue({ code: "custom", message, path: [path] });
  return z.NEVER;
}

export const presentationAssignmentSchema = presentationAssignmentDraft.transform((value, ctx) => {
  const prayerMoment = value.prayerMoment ?? null;
  const classroomId = value.classroomId;
  const freeResponsible = value.freeResponsible;
  if (value.kind === "PRAYER") {
    if (!prayerMoment) return rejeitarAtribuicao(ctx, "Escolha o momento da oração.", "prayerMoment");
    if (classroomId && freeResponsible) return rejeitarAtribuicao(ctx, "Escolha uma turma ou informe um responsável. Não use os dois ao mesmo tempo.", "freeResponsible");
    if (!classroomId && !freeResponsible) return rejeitarAtribuicao(ctx, "Escolha uma turma ou informe o nome do responsável.", "classroomId");
    if (freeResponsible && freeResponsible.length < 2) return rejeitarAtribuicao(ctx, "Informe o nome do responsável.", "freeResponsible");
    return { date: value.date, kind: value.kind, prayerMoment, classroomId, freeResponsible };
  }
  if (prayerMoment) return rejeitarAtribuicao(ctx, "Música e teatro não usam momento de oração.", "prayerMoment");
  if (freeResponsible) return rejeitarAtribuicao(ctx, "Música e teatro usam uma turma da edição.", "freeResponsible");
  if (!classroomId) return rejeitarAtribuicao(ctx, "Escolha a turma responsável.", "classroomId");
  return { date: value.date, kind: value.kind, prayerMoment: null, classroomId, freeResponsible: null };
});

export type PresentationCsvLine = {
  date: string;
  kind: PresentationKind;
  prayerMoment: PrayerMoment | null;
  turmaCsv: string | null;
  ageGroup: string | null;
  freeResponsible: string | null;
};

export function interpretarLinhaResponsavel(linha: {
  data: string;
  tipo: string;
  momentoOracao: string;
  turma: string;
  responsavelLivre: string;
}): { ok: true; value: PresentationCsvLine } | { ok: false; message: string } {
  const tipo = linha.tipo.trim().toLowerCase();
  const kind = presentationKindFromCsv[tipo as keyof typeof presentationKindFromCsv];
  if (!kind) return { ok: false, message: "O tipo precisa ser musica, teatro ou oracao." };
  if (!parseIsoDate(linha.data.trim())) return { ok: false, message: "Informe uma data válida." };
  const momentoTexto = linha.momentoOracao.trim().toLowerCase();
  const turma = linha.turma.trim();
  const livre = linha.responsavelLivre.trim();
  if (kind === "PRAYER") {
    if (!momentoTexto) return { ok: false, message: "A oração precisa de um momento." };
    const prayerMoment = prayerMomentFromCsv[momentoTexto as keyof typeof prayerMomentFromCsv];
    if (!prayerMoment) return { ok: false, message: "O momento da oração não é reconhecido." };
    if (turma && livre) return { ok: false, message: "A oração usa turma ou responsável livre, não os dois." };
    if (!turma && !livre) return { ok: false, message: "A oração precisa de uma turma ou de um responsável livre." };
    if (livre && (livre.length < 2 || livre.length > 160)) return { ok: false, message: "Confira o nome do responsável livre." };
    return { ok: true, value: { date: linha.data.trim(), kind, prayerMoment, turmaCsv: turma || null, ageGroup: turma || null, freeResponsible: livre || null } };
  }
  if (momentoTexto) return { ok: false, message: "Música e teatro não usam momento de oração." };
  if (livre) return { ok: false, message: "Música e teatro usam uma turma da edição." };
  if (!turma) return { ok: false, message: "Informe a turma responsável." };
  return { ok: true, value: { date: linha.data.trim(), kind, prayerMoment: null, turmaCsv: turma, ageGroup: turma, freeResponsible: null } };
}

export function normalizeFreeResponsible(value: string) {
  return normalizeName(value);
}

export function samePresentationAssignment(
  left: { date: string; kind: string; prayerMoment: string | null; classroomId: string | null; freeResponsible: string | null },
  right: { date: string; kind: string; prayerMoment: string | null; classroomId: string | null; freeResponsible: string | null },
) {
  return left.date === right.date
    && left.kind === right.kind
    && (left.prayerMoment ?? null) === (right.prayerMoment ?? null)
    && (left.classroomId ?? null) === (right.classroomId ?? null)
    && normalizeFreeResponsible(left.freeResponsible ?? "") === normalizeFreeResponsible(right.freeResponsible ?? "");
}

export function comparePresentationAssignments(
  left: { id: string; date: string; prayerMoment: PrayerMoment | null; classroomName: string | null; freeResponsible: string | null },
  right: { id: string; date: string; prayerMoment: PrayerMoment | null; classroomName: string | null; freeResponsible: string | null },
) {
  const pelaData = left.date.localeCompare(right.date);
  if (pelaData) return pelaData;
  const momentoEsquerda = left.prayerMoment ? prayerMomentOrder[left.prayerMoment] : -1;
  const momentoDireita = right.prayerMoment ? prayerMomentOrder[right.prayerMoment] : -1;
  if (momentoEsquerda !== momentoDireita) return momentoEsquerda - momentoDireita;
  const nomeEsquerda = left.classroomName ?? left.freeResponsible ?? "";
  const nomeDireita = right.classroomName ?? right.freeResponsible ?? "";
  return nomeEsquerda.localeCompare(nomeDireita, "pt-BR") || left.id.localeCompare(right.id);
}
