import {
  ageOn, birthRangeForAges, childRegistryQuerySchema, isoDate, isoDateSchema,
  type ChildRegistryItem, type ChildRegistryPage, type ChildRegistryQuery,
} from "@colonia/shared";
import { z } from "zod";
import { Prisma, type PrismaClient } from "./generated/client.js";
import { HttpError } from "./http.js";

type Sort = ChildRegistryQuery["sort"];
type RegistryRow = {
  id: string;
  full_name: string;
  birth_date: Date | string;
  name_key: string;
  enrollment_id: string | null;
  enrollment_status: string | null;
  enrollment_registered_at: Date | string | null;
  classroom_id: string | null;
  classroom_name: string | null;
  first_registered_at: Date | string | null;
  registered_key: string | null;
  has_prior_confirmed: boolean | string;
  has_prior_enrollment: boolean | string;
};

const enrollmentStatuses = ["WAITLISTED", "RESERVED", "CONFIRMED", "CANCELLED"] as const;
const cursorSchema = z.object({
  v: z.literal(1),
  sort: z.enum(["name_asc", "name_desc", "age_asc", "age_desc", "registered_asc", "registered_desc"]),
  id: z.uuid(),
  nameKey: z.string().min(1).max(400).optional(),
  birthDate: isoDateSchema.optional(),
  registeredAt: z.string().datetime().nullable().optional(),
}).strict();

const emptyPage: ChildRegistryPage = { items: [], nextCursor: null, total: 0 };

function asBoolean(value: boolean | string) {
  return value === true || value === "t" || value === "true";
}

function asIsoDate(value: Date | string) {
  if (typeof value === "string") return value.slice(0, 10);
  return isoDate(value);
}

function asTimestamp(value: Date | string | null) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function readCursor(sort: Sort, cursor: string | undefined) {
  if (!cursor) return null;
  try {
    const parsed = cursorSchema.safeParse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")));
    if (!parsed.success || parsed.data.sort !== sort) throw new HttpError(400, "Confira os dados informados.");
    const payload = parsed.data;
    if (sort.startsWith("name_") && !payload.nameKey) throw new HttpError(400, "Confira os dados informados.");
    if (sort.startsWith("age_") && !payload.birthDate) throw new HttpError(400, "Confira os dados informados.");
    if (sort.startsWith("registered_") && payload.registeredAt === undefined) throw new HttpError(400, "Confira os dados informados.");
    return payload;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Confira os dados informados.");
  }
}

function encodeCursor(sort: Sort, row: RegistryRow) {
  const payload: z.infer<typeof cursorSchema> = { v: 1, sort, id: row.id };
  if (sort.startsWith("name_")) payload.nameKey = row.name_key;
  if (sort.startsWith("age_")) payload.birthDate = asIsoDate(row.birth_date);
  if (sort.startsWith("registered_")) payload.registeredAt = row.registered_key;
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

type AgeWindow = { from: string | null; to: string | null };
type AgeSpan = { minAge: number; maxAge: number };

function ageBounds(referenceDate: string, query: ChildRegistryQuery, groupSpans?: AgeSpan[] | null): AgeWindow[] | null | undefined {
  if (groupSpans === null) return null;
  if (groupSpans) {
    const windows = groupSpans.flatMap((span) => {
      const minAge = query.ageMin == null ? span.minAge : Math.max(query.ageMin, span.minAge);
      const maxAge = query.ageMax == null ? span.maxAge : Math.min(query.ageMax, span.maxAge);
      if (minAge > maxAge) return [];
      return [birthRangeForAges(referenceDate, minAge, maxAge)];
    });
    return windows.length ? windows : null;
  }
  const minAge = query.ageMin ?? null;
  const maxAge = query.ageMax ?? null;
  if (minAge != null && maxAge != null && minAge > maxAge) return null;
  if (minAge == null && maxAge == null) return undefined;
  if (minAge != null && maxAge != null) return [birthRangeForAges(referenceDate, minAge, maxAge)];
  if (minAge != null) return [{ from: null, to: birthRangeForAges(referenceDate, minAge, minAge).to }];
  return [{ from: birthRangeForAges(referenceDate, maxAge!, maxAge!).from, to: null }];
}

async function spansDaFaixa(db: PrismaClient, editionId: string, ageGroup: string | undefined) {
  if (!ageGroup) return undefined;
  const rooms = await db.classroom.findMany({
    where: { editionId, ageGroup },
    select: { minAge: true, maxAge: true },
  });
  const spans = rooms.flatMap((room) => room.minAge == null || room.maxAge == null ? [] : [{ minAge: room.minAge, maxAge: room.maxAge }]);
  return spans.length ? spans : null;
}

function confirmedInAnotherEdition(editionId: string) {
  return Prisma.sql`EXISTS (
    SELECT 1 FROM colonia.enrollments earlier
    WHERE earlier.child_id = c.id
      AND earlier.edition_id <> ${editionId}::uuid
      AND earlier.status::text = 'CONFIRMED'
  )`;
}

function filtersFor(editionId: string, query: ChildRegistryQuery, bounds: AgeWindow[] | null | undefined) {
  if (bounds === null) return null;
  const parts: Prisma.Sql[] = [];
  if (query.q) parts.push(Prisma.sql`strpos(lower(regexp_replace(btrim(c.full_name), '\\s+', ' ', 'g')), lower(${query.q})) > 0`);
  if (query.status === "NONE") parts.push(Prisma.sql`e.id IS NULL`);
  else if (query.status) parts.push(Prisma.sql`e.status::text = ${query.status}`);
  if (query.classroomId) parts.push(Prisma.sql`e.classroom_id = ${query.classroomId}::uuid`);
  if (bounds?.length) {
    const janelas = bounds.map((janela) => {
      if (janela.from && janela.to) return Prisma.sql`(c.birth_date >= ${janela.from}::date AND c.birth_date <= ${janela.to}::date)`;
      if (janela.from) return Prisma.sql`c.birth_date >= ${janela.from}::date`;
      return Prisma.sql`c.birth_date <= ${janela.to}::date`;
    });
    parts.push(janelas.length === 1 ? janelas[0]! : Prisma.sql`(${Prisma.join(janelas, " OR ")})`);
  }
  if (query.history === "prior") parts.push(confirmedInAnotherEdition(editionId));
  if (query.history === "first") parts.push(Prisma.sql`NOT (${confirmedInAnotherEdition(editionId)})`);
  return parts.length ? Prisma.join(parts, " AND ") : Prisma.sql`TRUE`;
}

function orderBy(sort: Sort) {
  if (sort === "name_asc") return Prisma.sql`name_key ASC, id ASC`;
  if (sort === "name_desc") return Prisma.sql`name_key DESC, id ASC`;
  if (sort === "age_asc") return Prisma.sql`birth_date DESC, id ASC`;
  if (sort === "age_desc") return Prisma.sql`birth_date ASC, id ASC`;
  if (sort === "registered_asc") return Prisma.sql`registered_key ASC NULLS LAST, id ASC`;
  return Prisma.sql`registered_key DESC NULLS LAST, id ASC`;
}

function keyset(sort: Sort, payload: ReturnType<typeof readCursor>) {
  if (!payload) return Prisma.sql`TRUE`;
  if (sort === "name_asc") return Prisma.sql`(name_key, id) > (${payload.nameKey!}, ${payload.id}::uuid)`;
  if (sort === "name_desc") return Prisma.sql`(name_key < ${payload.nameKey!} OR (name_key = ${payload.nameKey!} AND id > ${payload.id}::uuid))`;
  if (sort === "age_asc") return Prisma.sql`(birth_date < ${payload.birthDate!}::date OR (birth_date = ${payload.birthDate!}::date AND id > ${payload.id}::uuid))`;
  if (sort === "age_desc") return Prisma.sql`(birth_date > ${payload.birthDate!}::date OR (birth_date = ${payload.birthDate!}::date AND id > ${payload.id}::uuid))`;
  if (payload.registeredAt == null) return Prisma.sql`registered_key IS NULL AND id > ${payload.id}::uuid`;
  if (sort === "registered_asc") {
    return Prisma.sql`(
      registered_key > ${payload.registeredAt}
      OR registered_key IS NULL
      OR (registered_key = ${payload.registeredAt} AND id > ${payload.id}::uuid)
    )`;
  }
  return Prisma.sql`(
    registered_key < ${payload.registeredAt}
    OR registered_key IS NULL
    OR (registered_key = ${payload.registeredAt} AND id > ${payload.id}::uuid)
  )`;
}

function visible(editionId: string, filters: Prisma.Sql) {
  return Prisma.sql`
    SELECT
      c.id,
      c.full_name,
      c.birth_date,
      lower(regexp_replace(btrim(c.full_name), '\\s+', ' ', 'g')) AS name_key,
      e.id AS enrollment_id,
      e.status::text AS enrollment_status,
      e.registered_at AS enrollment_registered_at,
      e.classroom_id,
      cl.name AS classroom_name,
      date_trunc('milliseconds', first_enrollment.first_registered_at) AS first_registered_at,
      to_char(date_trunc('milliseconds', first_enrollment.first_registered_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS registered_key,
      EXISTS (
        SELECT 1 FROM colonia.enrollments earlier
        WHERE earlier.child_id = c.id AND earlier.edition_id <> ${editionId}::uuid AND earlier.status::text = 'CONFIRMED'
      ) AS has_prior_confirmed,
      EXISTS (
        SELECT 1 FROM colonia.enrollments earlier
        WHERE earlier.child_id = c.id AND earlier.edition_id <> ${editionId}::uuid
      ) AS has_prior_enrollment
    FROM colonia.children c
    LEFT JOIN colonia.enrollments e ON e.child_id = c.id AND e.edition_id = ${editionId}::uuid
    LEFT JOIN colonia.classrooms cl ON cl.id = e.classroom_id
    LEFT JOIN LATERAL (
      SELECT MIN(previous.registered_at) AS first_registered_at
      FROM colonia.enrollments previous
      WHERE previous.child_id = c.id
    ) first_enrollment ON true
    WHERE ${filters}
  `;
}

function mapRow(row: RegistryRow, referenceDate: string): ChildRegistryItem {
  const status = enrollmentStatuses.find((item) => item === row.enrollment_status) ?? null;
  const registeredAt = asTimestamp(row.enrollment_registered_at);
  return {
    childId: row.id,
    fullName: row.full_name,
    birthDate: asIsoDate(row.birth_date),
    age: ageOn(asIsoDate(row.birth_date), referenceDate),
    enrollment: row.enrollment_id && status && registeredAt ? {
      id: row.enrollment_id,
      status,
      registeredAt,
      classroom: row.classroom_id ? { id: row.classroom_id, name: row.classroom_name ?? "" } : null,
    } : null,
    hasPriorConfirmedParticipation: asBoolean(row.has_prior_confirmed),
    hasPriorEnrollment: asBoolean(row.has_prior_enrollment),
    firstRegisteredAt: row.registered_key,
  };
}

export async function listChildRegistry(db: PrismaClient, editionId: string, referenceDate: string, query: ChildRegistryQuery): Promise<ChildRegistryPage> {
  const parsed = childRegistryQuerySchema.parse(query);
  const cursor = readCursor(parsed.sort, parsed.cursor);
  if (parsed.classroomId && !await db.classroom.findFirst({ where: { id: parsed.classroomId, editionId }, select: { id: true } })) {
    throw new HttpError(400, "A turma não pertence a esta edição.");
  }
  const filters = filtersFor(editionId, parsed, ageBounds(referenceDate, parsed, await spansDaFaixa(db, editionId, parsed.ageGroup)));
  if (!filters) return emptyPage;
  const totals = await db.$queryRaw<Array<{ total: number }>>(Prisma.sql`SELECT count(*)::int AS total FROM (${visible(editionId, filters)}) visible`);
  const rows = await db.$queryRaw<RegistryRow[]>(Prisma.sql`
    SELECT id, full_name, birth_date, name_key, enrollment_id, enrollment_status, enrollment_registered_at,
      classroom_id, classroom_name, first_registered_at, registered_key, has_prior_confirmed, has_prior_enrollment
    FROM (${visible(editionId, filters)}) visible
    WHERE ${keyset(parsed.sort, cursor)}
    ORDER BY ${orderBy(parsed.sort)}
    LIMIT ${parsed.limit + 1}
  `);
  const page = rows.slice(0, parsed.limit);
  return {
    items: page.map((row) => mapRow(row, referenceDate)),
    nextCursor: rows.length > parsed.limit && page.length ? encodeCursor(parsed.sort, page[page.length - 1]) : null,
    total: Number(totals[0]?.total ?? 0),
  };
}
