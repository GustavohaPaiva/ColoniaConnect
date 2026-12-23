import { exigirBancoLocal } from "./guarda.ts";
import { connectDatabase } from "../apps/api/src/db.ts";
import { hashPassword } from "../apps/api/src/security.ts";

exigirBancoLocal();
const db = connectDatabase();

const senha = "colonia-auditoria-local";
const passwordHash = await hashPassword(senha);
const dias = ["2027-01-09", "2027-01-10", "2027-01-16", "2027-01-17", "2027-01-23", "2027-01-24"];
const faixas = [
  { name: "5 anos", ageGroup: "5", minAge: 5, maxAge: 5 },
  { name: "6 anos", ageGroup: "6", minAge: 6, maxAge: 6 },
  { name: "7 anos", ageGroup: "7", minAge: 7, maxAge: 7 },
  { name: "8 anos", ageGroup: "8", minAge: 8, maxAge: 8 },
  { name: "9 anos", ageGroup: "9", minAge: 9, maxAge: 9 },
  { name: "10 anos", ageGroup: "10", minAge: 10, maxAge: 10 },
  { name: "11 anos", ageGroup: "11", minAge: 11, maxAge: 11 },
  { name: "12 anos", ageGroup: "12", minAge: 12, maxAge: 12 },
  { name: "Estágio", ageGroup: "13-15", minAge: 13, maxAge: 15 },
];

function dataUtc(iso: string) {
  return new Date(`${iso}T00:00:00.000Z`);
}

function nascimentoParaIdade(idade: number, indice: number) {
  const ano = 2027 - idade;
  const mes = String((indice % 12) + 1).padStart(2, "0");
  const dia = String((indice % 27) + 1).padStart(2, "0");
  return dataUtc(`${ano}-${mes}-${dia}`);
}

await db.editionOperatingDay.deleteMany();
await db.attendanceChange.deleteMany();
await db.attendance.deleteMany();
await db.attendanceCall.deleteMany();
await db.staffAttendanceChange.deleteMany();
await db.staffAttendance.deleteMany();
await db.notification.deleteMany();
await db.taskEvent.deleteMany();
await db.task.deleteMany();
await db.activityClassroom.deleteMany();
await db.activity.deleteMany();
await db.presentationAssignment.deleteMany();
await db.enrollment.deleteMany();
await db.childGuardian.deleteMany();
await db.child.deleteMany();
await db.guardian.deleteMany();
await db.participation.deleteMany();
await db.editionPermissionClassroom.deleteMany();
await db.editionPermissionTeam.deleteMany();
await db.editionPermission.deleteMany();
await db.editionAccess.deleteMany();
await db.session.deleteMany();
await db.user.deleteMany();
await db.classroom.deleteMany();
await db.team.deleteMany();
await db.edition.deleteMany();
await db.volunteer.deleteMany();

const rascunho = await db.edition.create({
  data: {
    year: 2026,
    name: "Colônia rascunho auditoria",
    status: "DRAFT",
    startDate: dataUtc("2026-01-10"),
    endDate: dataUtc("2026-01-25"),
    ageReferenceDate: dataUtc("2026-01-10"),
  },
});

const edicao = await db.edition.create({
  data: {
    year: 2027,
    name: "Colônia de Férias auditoria",
    status: "ACTIVE",
    startDate: dataUtc("2027-01-09"),
    endDate: dataUtc("2027-01-24"),
    ageReferenceDate: dataUtc("2027-01-09"),
    operatingDays: { create: dias.map((date) => ({ date: dataUtc(date) })) },
  },
});

const turmas = [];
for (const faixa of faixas) {
  turmas.push(await db.classroom.create({
    data: { editionId: edicao.id, ...faixa, capacity: 20, active: true },
  }));
}
const equipes = [];
for (const name of ["Cozinha", "Compras", "Recreação"]) {
  equipes.push(await db.team.create({ data: { editionId: edicao.id, name, active: true } }));
}

const coordenacaoVoluntario = await db.volunteer.create({ data: { fullName: "Coordenação Auditoria" } });
const coordenacao = await db.user.create({
  data: {
    username: "auditoria.coord",
    passwordHash,
    generalCoordination: true,
    volunteerId: coordenacaoVoluntario.id,
  },
});
await db.editionAccess.create({ data: { editionId: rascunho.id, volunteerId: coordenacaoVoluntario.id, kind: "COORDINATION", active: true } });
await db.editionAccess.create({ data: { editionId: edicao.id, volunteerId: coordenacaoVoluntario.id, kind: "COORDINATION", active: true } });

const voluntarios = [coordenacaoVoluntario];
for (let i = 1; i <= 89; i++) {
  voluntarios.push(await db.volunteer.create({
    data: { fullName: `Voluntário Fictício ${String(i).padStart(2, "0")}`, phone: `1190000${String(i).padStart(4, "0")}` },
  }));
}

for (let i = 0; i < turmas.length; i++) {
  const pessoa = voluntarios[i + 1]!;
  await db.editionAccess.create({ data: { editionId: edicao.id, volunteerId: pessoa.id, kind: "OPERATIONAL", active: true } });
  await db.participation.create({
    data: {
      editionId: edicao.id,
      volunteerId: pessoa.id,
      participationFunction: "COORDINATOR",
      classroomId: turmas[i]!.id,
      active: true,
    },
  });
}
for (let i = 0; i < equipes.length; i++) {
  const pessoa = voluntarios[10 + i]!;
  await db.editionAccess.create({ data: { editionId: edicao.id, volunteerId: pessoa.id, kind: "OPERATIONAL", active: true } });
  await db.participation.create({
    data: {
      editionId: edicao.id,
      volunteerId: pessoa.id,
      participationFunction: "COORDINATOR",
      teamId: equipes[i]!.id,
      active: true,
    },
  });
}
for (let i = 13; i < voluntarios.length; i++) {
  const pessoa = voluntarios[i]!;
  const turma = turmas[i % turmas.length]!;
  await db.participation.create({
    data: {
      editionId: edicao.id,
      volunteerId: pessoa.id,
      participationFunction: "MONITOR",
      classroomId: turma.id,
      active: true,
    },
  });
}

const criancas = [];
for (let i = 0; i < 180; i++) {
  const turma = turmas[Math.floor(i / 20)]!;
  const idade = turma.minAge ?? 6;
  const child = await db.child.create({
    data: {
      fullName: `Criança Fictícia ${String(i + 1).padStart(3, "0")}`,
      birthDate: nascimentoParaIdade(idade, i),
    },
  });
  criancas.push(child);
  await db.enrollment.create({
    data: {
      editionId: edicao.id,
      childId: child.id,
      classroomId: turma.id,
      status: "CONFIRMED",
    },
  });
}

for (let d = 0; d < dias.length; d++) {
  const date = dataUtc(dias[d]!);
  for (const turma of turmas) {
    const matriculas = await db.enrollment.findMany({
      where: { editionId: edicao.id, classroomId: turma.id, status: "CONFIRMED" },
      select: { id: true },
    });
    for (const [indice, matricula] of matriculas.entries()) {
      await db.attendance.create({
        data: {
          enrollmentId: matricula.id,
          date,
          status: indice % 7 === 0 ? "ABSENT" : "PRESENT",
          markedById: coordenacao.id,
        },
      });
    }
    if (d < 5) {
      await db.attendanceCall.create({
        data: {
          editionId: edicao.id,
          classroomId: turma.id,
          date,
          closedAt: new Date(),
          closedById: coordenacao.id,
        },
      });
    }
  }
}

for (let i = 0; i < 40; i++) {
  await db.activity.create({
    data: {
      editionId: edicao.id,
      title: `Atividade fictícia ${i + 1}`,
      date: dataUtc(dias[i % dias.length]!),
      startTime: "09:00",
      endTime: "10:00",
      origin: "GENERAL",
      wholeEdition: true,
      createdById: coordenacao.id,
    },
  });
}

for (let i = 0; i < 30; i++) {
  await db.task.create({
    data: {
      editionId: edicao.id,
      title: `Tarefa fictícia ${i + 1}`,
      details: "Carga de auditoria local.",
      status: i % 3 === 0 ? "PENDING_APPROVAL" : "READY",
      createdById: coordenacao.id,
      targetClassroomId: turmas[i % turmas.length]!.id,
    },
  });
}

for (let i = 0; i < 20; i++) {
  await db.notification.create({
    data: {
      userId: coordenacao.id,
      editionId: edicao.id,
      kind: "SCHEDULE",
      title: `Aviso fictício ${i + 1}`,
      body: "Notificação de auditoria local.",
    },
  });
}

const contagens = {
  editions: await db.edition.count(),
  children: await db.child.count(),
  enrollments: await db.enrollment.count(),
  volunteers: await db.volunteer.count(),
  classrooms: await db.classroom.count(),
  attendance: await db.attendance.count(),
  activities: await db.activity.count(),
  tasks: await db.task.count(),
  notifications: await db.notification.count(),
  editionId: edicao.id,
  classroomId: turmas[1]!.id,
  username: "auditoria.coord",
};
console.log(JSON.stringify(contagens, null, 2));
await db.$disconnect();
