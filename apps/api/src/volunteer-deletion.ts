import type { PrismaClient } from "./generated/client.js";

type Db = PrismaClient | Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

function juntar(partes: string[]) {
  if (partes.length <= 1) return partes[0] ?? "";
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

function textoVinculo(total: number, singular: string, plural: string) {
  return total > 0 ? `${total} ${total === 1 ? singular : plural}` : null;
}

export async function impedimentosExclusaoVoluntario(
  db: Db,
  volunteerId: string,
  actorVolunteerId: string,
) {
  const volunteer = await db.volunteer.findUnique({
    where: { id: volunteerId },
    select: {
      id: true,
      user: { select: { id: true, generalCoordination: true } },
    },
  });
  if (!volunteer) return { found: false as const, reasons: ["Voluntário não encontrado."] };

  const reasons: string[] = [];
  if (volunteerId === actorVolunteerId) reasons.push("Não é possível excluir o próprio cadastro.");
  if (volunteer.user?.generalCoordination) reasons.push("A coordenação geral não pode ser excluída.");
  if (volunteer.user) reasons.push("Este cadastro possui conta de usuário.");

  const [
    acessos,
    participacoes,
    vinculosAntigos,
    presencas,
    alteracoesPresenca,
    tarefas,
    permissoes,
    observacoes,
    ocorrencias,
    auditorias,
  ] = await Promise.all([
    db.editionAccess.count({ where: { volunteerId } }),
    db.participation.count({ where: { volunteerId } }),
    db.editionAssignment.count({ where: { volunteerId } }),
    db.staffAttendance.count({ where: { volunteerId } }),
    db.staffAttendanceChange.count({ where: { volunteerId } }),
    db.task.count({ where: { assigneeVolunteerId: volunteerId } }),
    db.editionPermission.count({ where: { volunteerId } }),
    db.volunteerNote.count({ where: { volunteerId, kind: "OBSERVATION" } }),
    db.volunteerNote.count({ where: { volunteerId, kind: "OCCURRENCE" } }),
    db.auditLog.count({ where: { targetId: volunteerId, action: { not: "volunteer.registered" } } }),
  ]);

  const autoria = volunteer.user
    ? await Promise.all([
      db.occurrence.count({ where: { createdBy: volunteer.user.id } }),
      db.occurrence.count({ where: { closedById: volunteer.user.id } }),
      db.occurrenceRevision.count({ where: { actorId: volunteer.user.id } }),
      db.classroomDiaryEntry.count({ where: { createdById: volunteer.user.id } }),
      db.classroomDiaryRevision.count({ where: { actorId: volunteer.user.id } }),
      db.volunteerNote.count({ where: { createdById: volunteer.user.id } }),
      db.auditLog.count({ where: { actorId: volunteer.user.id } }),
      db.attendance.count({ where: { markedById: volunteer.user.id } }),
      db.task.count({ where: { createdById: volunteer.user.id } }),
    ]).then((totais) => totais.reduce((soma, item) => soma + item, 0))
    : 0;

  const vinculos = [
    textoVinculo(acessos, "acesso em edição", "acessos em edições"),
    textoVinculo(participacoes, "participação", "participações"),
    textoVinculo(vinculosAntigos, "vínculo antigo", "vínculos antigos"),
    textoVinculo(presencas + alteracoesPresenca, "registro de presença", "registros de presença"),
    textoVinculo(tarefas, "tarefa", "tarefas"),
    textoVinculo(permissoes, "permissão", "permissões"),
    observacoes || ocorrencias ? "histórico de observação ou ocorrência" : null,
    textoVinculo(autoria, "registro de autoria", "registros de autoria"),
    textoVinculo(auditorias, "auditoria vinculada", "auditorias vinculadas"),
  ].filter((item): item is string => Boolean(item));

  if (vinculos.length) reasons.push(`Este cadastro possui ${juntar(vinculos)}.`);
  return { found: true as const, reasons, allowed: reasons.length === 0 };
}

export function mensagemExclusaoVoluntario(reasons: string[]) {
  if (!reasons.length) return null;
  return `Não é possível excluir este voluntário. ${reasons.join(" ")}`;
}
