import {
  isoDate, isoDateSchema, volunteerRegistryQuerySchema,
  type VolunteerRegistryItem, type VolunteerRegistryPage, type VolunteerRegistryQuery,
} from "@colonia/shared";
import { z } from "zod";
import { Prisma, type PrismaClient } from "./generated/client.js";
import { HttpError } from "./http.js";

type Sort = VolunteerRegistryQuery["sort"];
type RegistryRow = {
  id: string;
  full_name: string;
  name_key: string;
  birth_date: Date | string | null;
  created_at: Date | string | null;
  role: string | null;
  active: boolean | string | null;
  team_name: string | null;
  classroom_name: string | null;
  has_prior: boolean | string;
  several?: boolean | string | null;
};

const cursorSchema = z.object({
  v: z.literal(1),
  sort: z.enum(["name_asc", "name_desc", "birth_asc", "birth_desc", "created_asc", "created_desc"]),
  id: z.uuid(),
  nameKey: z.string().min(1).max(400).optional(),
  birthDate: isoDateSchema.nullable().optional(),
  createdAt: z.string().datetime().nullable().optional(),
}).strict();

function asBoolean(value: boolean | string | null) {
  return value === true || value === "t" || value === "true";
}

function asIsoDate(value: Date | string | null) {
  if (!value) return null;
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
    if (sort.startsWith("birth_") && payload.birthDate === undefined) throw new HttpError(400, "Confira os dados informados.");
    if (sort.startsWith("created_") && payload.createdAt === undefined) throw new HttpError(400, "Confira os dados informados.");
    return payload;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Confira os dados informados.");
  }
}

function encodeCursor(sort: Sort, row: RegistryRow) {
  const payload: z.infer<typeof cursorSchema> = { v: 1, sort, id: row.id };
  if (sort.startsWith("name_")) payload.nameKey = row.name_key;
  if (sort.startsWith("birth_")) payload.birthDate = asIsoDate(row.birth_date);
  if (sort.startsWith("created_")) payload.createdAt = asTimestamp(row.created_at);
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function priorParticipation(editionId: string) {
  return Prisma.sql`(
    EXISTS (
      SELECT 1 FROM colonia.edition_assignments earlier
      WHERE earlier.volunteer_id = v.id
        AND earlier.edition_id <> ${editionId}::uuid
    )
    OR EXISTS (
      SELECT 1 FROM colonia.participations earlier
      WHERE earlier.volunteer_id = v.id
        AND earlier.edition_id <> ${editionId}::uuid
    )
  )`;
}

function participacaoNaEdicao(editionId: string, extra: Prisma.Sql = Prisma.sql`TRUE`) {
  return Prisma.sql`EXISTS (
    SELECT 1 FROM colonia.participations p
    WHERE p.volunteer_id = v.id
      AND p.edition_id = ${editionId}::uuid
      AND ${extra}
  )`;
}

function filtersFor(editionId: string, query: VolunteerRegistryQuery) {
  const parts: Prisma.Sql[] = [];
  if (query.q) parts.push(Prisma.sql`strpos(lower(regexp_replace(btrim(v.full_name), '\\s+', ' ', 'g')), lower(${query.q})) > 0`);
  if (query.role) parts.push(Prisma.sql`(a.role::text = ${query.role} OR ${participacaoNaEdicao(editionId, Prisma.sql`p.active AND p.participation_function::text = ${query.role}`)})`);
  if (query.teamId) parts.push(Prisma.sql`(a.team_id = ${query.teamId}::uuid OR ${participacaoNaEdicao(editionId, Prisma.sql`p.active AND p.team_id = ${query.teamId}::uuid`)})`);
  if (query.status === "NONE") parts.push(Prisma.sql`a.volunteer_id IS NULL AND NOT ${participacaoNaEdicao(editionId)}`);
  if (query.status === "ACTIVE") parts.push(Prisma.sql`((a.volunteer_id IS NOT NULL AND a.active) OR ${participacaoNaEdicao(editionId, Prisma.sql`p.active`)})`);
  if (query.status === "INACTIVE") parts.push(Prisma.sql`(
    (a.volunteer_id IS NOT NULL OR ${participacaoNaEdicao(editionId)})
    AND NOT (COALESCE(a.active, false) OR ${participacaoNaEdicao(editionId, Prisma.sql`p.active`)})
  )`);
  if (query.history === "prior") parts.push(priorParticipation(editionId));
  if (query.history === "first") parts.push(Prisma.sql`NOT (${priorParticipation(editionId)})`);
  return parts.length ? Prisma.join(parts, " AND ") : Prisma.sql`TRUE`;
}

function orderBy(sort: Sort) {
  if (sort === "name_asc") return Prisma.sql`name_key ASC, id ASC`;
  if (sort === "name_desc") return Prisma.sql`name_key DESC, id ASC`;
  if (sort === "birth_asc") return Prisma.sql`birth_date ASC NULLS LAST, id ASC`;
  if (sort === "birth_desc") return Prisma.sql`birth_date DESC NULLS LAST, id ASC`;
  if (sort === "created_asc") return Prisma.sql`created_at ASC NULLS LAST, id ASC`;
  return Prisma.sql`created_at DESC NULLS LAST, id ASC`;
}

function keyset(sort: Sort, payload: ReturnType<typeof readCursor>) {
  if (!payload) return Prisma.sql`TRUE`;
  if (sort === "name_asc") return Prisma.sql`(name_key, id) > (${payload.nameKey!}, ${payload.id}::uuid)`;
  if (sort === "name_desc") return Prisma.sql`(name_key < ${payload.nameKey!} OR (name_key = ${payload.nameKey!} AND id > ${payload.id}::uuid))`;
  if (sort.startsWith("birth_")) return dateKeyset(sort === "birth_asc", "birth_date", "date", payload.birthDate ?? null, payload.id);
  return dateKeyset(sort === "created_asc", "created_at", "timestamptz", payload.createdAt ?? null, payload.id);
}

function dateKeyset(ascending: boolean, column: "birth_date" | "created_at", cast: "date" | "timestamptz", value: string | null, id: string) {
  const field = Prisma.raw(column);
  if (value == null) return Prisma.sql`${field} IS NULL AND id > ${id}::uuid`;
  const compared = cast === "date" ? Prisma.sql`${value}::date` : Prisma.sql`${value}::timestamptz`;
  if (ascending) {
    return Prisma.sql`(
      ${field} > ${compared}
      OR ${field} IS NULL
      OR (${field} = ${compared} AND id > ${id}::uuid)
    )`;
  }
  return Prisma.sql`(
    ${field} < ${compared}
    OR ${field} IS NULL
    OR (${field} = ${compared} AND id > ${id}::uuid)
  )`;
}

function visible(editionId: string, filters: Prisma.Sql) {
  return Prisma.sql`
    SELECT
      v.id,
      v.full_name,
      lower(regexp_replace(btrim(v.full_name), '\\s+', ' ', 'g')) AS name_key,
      v.birth_date,
      v.created_at,
      CASE
        WHEN a.volunteer_id IS NOT NULL THEN a.role::text
        WHEN COALESCE(part.active_count, 0) = 1 THEN part.function
        ELSE NULL
      END AS role,
      CASE
        WHEN a.volunteer_id IS NOT NULL THEN a.active
        WHEN COALESCE(part.active_count, 0) > 0 THEN TRUE
        ELSE NULL
      END AS active,
      CASE
        WHEN a.volunteer_id IS NOT NULL THEN t.name
        WHEN COALESCE(part.active_count, 0) = 1 THEN part.team_name
        ELSE NULL
      END AS team_name,
      CASE
        WHEN a.volunteer_id IS NOT NULL THEN c.name
        WHEN COALESCE(part.active_count, 0) = 1 THEN part.classroom_name
        ELSE NULL
      END AS classroom_name,
      ${priorParticipation(editionId)} AS has_prior,
      (a.volunteer_id IS NULL AND COALESCE(part.active_count, 0) > 1) AS several
    FROM colonia.volunteers v
    LEFT JOIN colonia.edition_assignments a
      ON a.volunteer_id = v.id AND a.edition_id = ${editionId}::uuid
    LEFT JOIN colonia.teams t ON t.id = a.team_id
    LEFT JOIN colonia.classrooms c ON c.id = a.classroom_id
    LEFT JOIN LATERAL (
      SELECT
        count(*) FILTER (WHERE p.active)::int AS active_count,
        (array_agg(p.participation_function::text) FILTER (WHERE p.active))[1] AS function,
        (array_agg(tm.name) FILTER (WHERE p.active AND tm.name IS NOT NULL))[1] AS team_name,
        (array_agg(cr.name) FILTER (WHERE p.active AND cr.name IS NOT NULL))[1] AS classroom_name
      FROM colonia.participations p
      LEFT JOIN colonia.teams tm ON tm.id = p.team_id
      LEFT JOIN colonia.classrooms cr ON cr.id = p.classroom_id
      WHERE p.volunteer_id = v.id AND p.edition_id = ${editionId}::uuid
    ) part ON TRUE
    WHERE ${filters}
  `;
}

function mapRow(row: RegistryRow): VolunteerRegistryItem {
  if (asBoolean(row.several ?? null)) {
    return {
      volunteerId: row.id,
      fullName: row.full_name,
      participation: { role: "MONITOR", active: true, teamName: null, classroomName: null, several: true },
      hasPriorParticipation: asBoolean(row.has_prior),
    };
  }
  const role = row.role?.trim() ? row.role : null;
  return {
    volunteerId: row.id,
    fullName: row.full_name,
    participation: role ? {
      role,
      active: asBoolean(row.active),
      teamName: row.team_name,
      classroomName: row.classroom_name,
    } : null,
    hasPriorParticipation: asBoolean(row.has_prior),
  };
}

export async function listVolunteerRegistry(db: PrismaClient, query: VolunteerRegistryQuery): Promise<VolunteerRegistryPage> {
  const parsed = volunteerRegistryQuerySchema.parse(query);
  const cursor = readCursor(parsed.sort, parsed.cursor);
  if (!await db.edition.findFirst({ where: { id: parsed.editionId }, select: { id: true } })) {
    throw new HttpError(400, "A edição não foi encontrada.");
  }
  if (parsed.teamId && !await db.team.findFirst({ where: { id: parsed.teamId, editionId: parsed.editionId }, select: { id: true } })) {
    throw new HttpError(400, "A equipe não pertence a esta edição.");
  }
  const filters = filtersFor(parsed.editionId, parsed);
  const totals = await db.$queryRaw<Array<{ total: number }>>(Prisma.sql`SELECT count(*)::int AS total FROM (${visible(parsed.editionId, filters)}) visible`);
  const rows = await db.$queryRaw<RegistryRow[]>(Prisma.sql`
    SELECT id, full_name, name_key, birth_date, created_at, role, active, team_name, classroom_name, has_prior, several
    FROM (${visible(parsed.editionId, filters)}) visible
    WHERE ${keyset(parsed.sort, cursor)}
    ORDER BY ${orderBy(parsed.sort)}
    LIMIT ${parsed.limit + 1}
  `);
  const page = rows.slice(0, parsed.limit);
  return {
    items: page.map(mapRow),
    nextCursor: rows.length > parsed.limit && page.length ? encodeCursor(parsed.sort, page[page.length - 1]) : null,
    total: Number(totals[0]?.total ?? 0),
  };
}
