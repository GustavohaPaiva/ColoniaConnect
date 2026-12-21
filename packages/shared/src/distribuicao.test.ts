import { expect, test } from "vitest";
import {
  buildDistributionSnapshot,
  distributionInputSchema,
  planActivation,
  planDistribution,
  planParticipationChange,
  planRosterSave,
  rosterByDestination,
  rosterRevision,
  rosterSaveSchema,
  type DestinationState,
  type ParticipationRecord,
  type VolunteerIdentity,
} from "./distribuicao.js";

const edicao = "11111111-1111-4111-8111-111111111111";
const outraEdicao = "22222222-2222-4222-8222-222222222222";
const ana = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const bruno = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const carla = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const sala = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const cozinha = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const recreacao = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const financeiro = "99999999-9999-4999-8999-999999999999";
const inativa = "88888888-8888-4888-8888-888888888888";
const participacaoAna = "12121212-1212-4121-8121-121212121212";
const participacaoBruno = "34343434-3434-4343-8343-343434343434";
const participacaoCarla = "56565656-5656-4565-8565-565656565656";

const voluntarios: VolunteerIdentity[] = [
  { id: ana, fullName: "Ana Lima" },
  { id: bruno, fullName: "Bruno Costa" },
  { id: carla, fullName: "Carla Nunes" },
];

const destinos: DestinationState[] = [
  { kind: "classroom", id: sala, name: "6 anos", active: true, finance: false },
  { kind: "classroom", id: inativa, name: "8 anos", active: false, finance: false },
  { kind: "team", id: cozinha, name: "Cozinha", active: true, finance: false },
  { kind: "team", id: recreacao, name: "Recreação", active: true, finance: false },
  { kind: "team", id: financeiro, name: "Financeiro", active: true, finance: true },
];

function linha(parcial: Partial<ParticipationRecord> & Pick<ParticipationRecord, "id" | "volunteerId" | "volunteerName" | "participationFunction">): ParticipationRecord {
  return { editionId: edicao, classroomId: null, teamId: null, active: true, ...parcial };
}

const anaCozinha = linha({
  id: participacaoAna,
  volunteerId: ana,
  volunteerName: "Ana Lima",
  participationFunction: "COORDINATOR",
  teamId: cozinha,
});

function distribuir(parcial: Parameters<typeof planDistribution>[0], participations: ParticipationRecord[] = []) {
  return planDistribution(parcial, { destinations: destinos, participations, volunteers: voluntarios });
}

test("o contrato recusa coordenador em lote, pessoa repetida e campo de senha", () => {
  const destino = { kind: "team" as const, id: cozinha };
  const base = { volunteerIds: [ana], destination: destino, participationFunction: "VOLUNTEER" as const };
  expect(distributionInputSchema.safeParse({ ...base, participationFunction: "COORDINATOR", volunteerIds: [ana, bruno] }).success).toBe(false);
  expect(distributionInputSchema.safeParse({ ...base, volunteerIds: [ana, ana] }).success).toBe(false);
  expect(distributionInputSchema.safeParse({ ...base, password: "segredo-local" }).success).toBe(false);
  expect(distributionInputSchema.safeParse({
    ...base,
    participationFunction: "COORDINATOR",
    replacement: { participationId: participacaoAna, participationFunction: "COORDINATOR" },
  }).success).toBe(false);
  expect(distributionInputSchema.safeParse(base).success).toBe(true);
});

test("uma pessoa entra em turma e equipe e o lote reativa quem foi removido", () => {
  const removida = linha({
    id: participacaoBruno,
    volunteerId: bruno,
    volunteerName: "Bruno Costa",
    participationFunction: "MONITOR",
    teamId: cozinha,
    active: false,
  });
  const lote = distribuir({
    editionId: edicao,
    volunteerIds: [bruno, carla],
    destination: { kind: "team", id: cozinha },
    participationFunction: "VOLUNTEER",
  }, [removida]);
  expect(lote).toEqual({
    ok: true,
    writes: [
      { kind: "reactivate", participationId: participacaoBruno, participationFunction: "VOLUNTEER" },
      { kind: "create", volunteerId: carla, participationFunction: "VOLUNTEER", classroomId: null, teamId: cozinha },
    ],
  });

  const segunda = distribuir({
    editionId: edicao,
    volunteerIds: [carla],
    destination: { kind: "classroom", id: sala },
    participationFunction: "MONITOR",
  }, [linha({ id: participacaoCarla, volunteerId: carla, volunteerName: "Carla Nunes", participationFunction: "VOLUNTEER", teamId: cozinha })]);
  expect(segunda).toMatchObject({ ok: true, writes: [{ kind: "create", classroomId: sala, teamId: null, participationFunction: "MONITOR" }] });
});

test("duplicidade, destino inativo, financeiro e dois coordenadores são recusados", () => {
  const ativa = linha({ id: participacaoAna, volunteerId: ana, volunteerName: "Ana Lima", participationFunction: "VOLUNTEER", teamId: cozinha });
  const duplicada = distribuir({
    editionId: edicao,
    volunteerIds: [ana, bruno],
    destination: { kind: "team", id: cozinha },
    participationFunction: "SUPPORT",
  }, [ativa]);
  expect(duplicada).toMatchObject({ ok: false, status: 409 });
  if (!duplicada.ok) expect(duplicada.message).toMatch(/Ana Lima já participa da equipe Cozinha/);

  expect(distribuir({
    editionId: edicao,
    volunteerIds: [bruno],
    destination: { kind: "classroom", id: inativa },
    participationFunction: "VOLUNTEER",
  })).toMatchObject({ ok: false, status: 409, message: expect.stringMatching(/inativo/) });

  expect(distribuir({
    editionId: edicao,
    volunteerIds: [bruno],
    destination: { kind: "team", id: financeiro },
    participationFunction: "VOLUNTEER",
  })).toMatchObject({ ok: false, status: 409, message: expect.stringMatching(/Financeiro/) });

  expect(distribuir({
    editionId: edicao,
    volunteerIds: [ana, bruno],
    destination: { kind: "team", id: cozinha },
    participationFunction: "COORDINATOR",
  })).toMatchObject({ ok: false, status: 409, message: expect.stringMatching(/uma pessoa por destino/) });

  expect(distribuir({
    editionId: edicao,
    volunteerIds: ["abababab-abab-4aba-8aba-abababababab"],
    destination: { kind: "team", id: cozinha },
    participationFunction: "VOLUNTEER",
  })).toMatchObject({ ok: false, status: 400, message: expect.stringMatching(/cadastrados/) });
});

test("a substituição nomeia o coordenador atual e pode trocar a função ou remover", () => {
  const semConfirmacao = distribuir({
    editionId: edicao,
    volunteerIds: [bruno],
    destination: { kind: "team", id: cozinha },
    participationFunction: "COORDINATOR",
  }, [anaCozinha]);
  expect(semConfirmacao).toMatchObject({ ok: false, status: 409 });
  if (!semConfirmacao.ok) expect(semConfirmacao.message).toMatch(/Ana Lima é o coordenador da equipe Cozinha/);

  expect(distribuir({
    editionId: edicao,
    volunteerIds: [bruno],
    destination: { kind: "team", id: cozinha },
    participationFunction: "COORDINATOR",
    replacement: { participationId: participacaoAna, participationFunction: "VOLUNTEER" },
  }, [anaCozinha])).toEqual({
    ok: true,
    writes: [
      { kind: "replace-function", participationId: participacaoAna, participationFunction: "VOLUNTEER" },
      { kind: "create", volunteerId: bruno, participationFunction: "COORDINATOR", classroomId: null, teamId: cozinha },
    ],
  });

  expect(distribuir({
    editionId: edicao,
    volunteerIds: [bruno],
    destination: { kind: "team", id: cozinha },
    participationFunction: "COORDINATOR",
    replacement: { participationId: participacaoAna, participationFunction: null },
  }, [anaCozinha])).toMatchObject({
    ok: true,
    writes: [
      { kind: "deactivate", participationId: participacaoAna },
      { kind: "create", volunteerId: bruno, participationFunction: "COORDINATOR" },
    ],
  });

  expect(distribuir({
    editionId: edicao,
    volunteerIds: [bruno],
    destination: { kind: "team", id: cozinha },
    participationFunction: "COORDINATOR",
    replacement: { participationId: participacaoBruno, participationFunction: "SUPPORT" },
  }, [anaCozinha])).toMatchObject({ ok: false, message: expect.stringMatching(/coordenação atual/) });

  expect(distribuir({
    editionId: edicao,
    volunteerIds: [ana],
    destination: { kind: "team", id: cozinha },
    participationFunction: "COORDINATOR",
  }, [anaCozinha])).toMatchObject({ ok: false, message: expect.stringMatching(/já é o coordenador/) });
});

test("alterar função ou destino e a coordenação de outra edição não interferem", () => {
  const contexto = {
    destinations: destinos,
    participations: [
      anaCozinha,
      linha({
        id: participacaoBruno,
        editionId: outraEdicao,
        volunteerId: bruno,
        volunteerName: "Bruno Costa",
        participationFunction: "COORDINATOR",
        teamId: cozinha,
      }),
    ],
  };
  expect(planParticipationChange({
    participationId: participacaoAna,
    participationFunction: "SUPPORT",
    destination: { kind: "team", id: cozinha },
  }, contexto)).toEqual({
    ok: true,
    writes: [{ kind: "replace-function", participationId: participacaoAna, participationFunction: "SUPPORT" }],
  });

  expect(planParticipationChange({
    participationId: participacaoAna,
    participationFunction: "COORDINATOR",
    destination: { kind: "classroom", id: sala },
  }, contexto)).toMatchObject({ ok: true, writes: [{ kind: "move", participationId: participacaoAna, classroomId: sala, teamId: null }] });

  const ocupada = linha({ id: participacaoCarla, volunteerId: carla, volunteerName: "Carla Nunes", participationFunction: "COORDINATOR", classroomId: sala });
  expect(planParticipationChange({
    participationId: participacaoAna,
    participationFunction: "COORDINATOR",
    destination: { kind: "classroom", id: sala },
    replacement: { participationId: participacaoCarla, participationFunction: "MONITOR" },
  }, { ...contexto, participations: [...contexto.participations, ocupada] })).toMatchObject({
    ok: true,
    writes: [
      { kind: "replace-function", participationId: participacaoCarla, participationFunction: "MONITOR" },
      { kind: "move", participationId: participacaoAna },
    ],
  });

  expect(planParticipationChange({
    participationId: participacaoAna,
    participationFunction: "VOLUNTEER",
    destination: { kind: "classroom", id: inativa },
  }, contexto)).toMatchObject({ ok: false, message: expect.stringMatching(/inativo/) });

  expect(planParticipationChange({
    participationId: participacaoAna,
    participationFunction: "COORDINATOR",
    destination: { kind: "team", id: cozinha },
  }, { destinations: destinos, participations: [{ ...anaCozinha, active: false, participationFunction: "VOLUNTEER" }] })).toMatchObject({
    ok: true,
    writes: [{ kind: "replace-function", participationFunction: "COORDINATOR" }],
  });
});

test("remover preserva a linha e reativar coordenador exige substituição", () => {
  const contexto = { destinations: destinos, participations: [anaCozinha] };
  expect(planActivation({ participationId: participacaoAna, active: false }, contexto)).toEqual({
    ok: true,
    writes: [{ kind: "deactivate", participationId: participacaoAna }],
  });
  expect(planActivation({ participationId: participacaoAna, active: false }, {
    destinations: destinos,
    participations: [{ ...anaCozinha, active: false }],
  })).toEqual({ ok: true, writes: [] });

  const inativaAna = { ...anaCozinha, active: false };
  const brunoCoordenador = linha({
    id: participacaoBruno,
    volunteerId: bruno,
    volunteerName: "Bruno Costa",
    participationFunction: "COORDINATOR",
    teamId: cozinha,
  });
  expect(planActivation({ participationId: participacaoAna, active: true }, {
    destinations: destinos,
    participations: [inativaAna, brunoCoordenador],
  })).toMatchObject({ ok: false, message: expect.stringMatching(/Bruno Costa/) });

  expect(planActivation({
    participationId: participacaoAna,
    active: true,
    replacement: { participationId: participacaoBruno, participationFunction: null },
  }, { destinations: destinos, participations: [inativaAna, brunoCoordenador] })).toEqual({
    ok: true,
    writes: [
      { kind: "deactivate", participationId: participacaoBruno },
      { kind: "reactivate", participationId: participacaoAna, participationFunction: "COORDINATOR" },
    ],
  });

  expect(planActivation({ participationId: participacaoAna, active: true }, {
    destinations: destinos,
    participations: [{ ...inativaAna, classroomId: inativa, teamId: null }],
  })).toMatchObject({ ok: false, message: expect.stringMatching(/inativo/) });
});

test("os indicadores contam pessoas distintas e isolam a edição", () => {
  const outra = linha({
    id: "77777777-7777-4777-8777-777777777777",
    editionId: outraEdicao,
    volunteerId: ana,
    volunteerName: "Ana Lima",
    participationFunction: "COORDINATOR",
    teamId: cozinha,
  });
  const brunoRemovido = linha({
    id: participacaoBruno,
    volunteerId: bruno,
    volunteerName: "Bruno Costa",
    participationFunction: "VOLUNTEER",
    classroomId: sala,
    active: false,
  });
  const carlaSala = linha({ id: participacaoCarla, volunteerId: carla, volunteerName: "Carla Nunes", participationFunction: "MONITOR", classroomId: sala });
  const carlaEquipe = linha({
    id: "67676767-6767-4676-8676-676767676767",
    volunteerId: carla,
    volunteerName: "Carla Nunes",
    participationFunction: "SUPPORT",
    teamId: recreacao,
  });
  const retrato = buildDistributionSnapshot({
    editionId: edicao,
    volunteers: [...voluntarios, { id: ana, fullName: "Ana Lima" }],
    participations: [outra, brunoRemovido, carlaSala, carlaEquipe],
    classrooms: [
      { id: sala, name: "6 anos", active: true },
      { id: inativa, name: "8 anos", active: false },
    ],
    teams: [
      { id: cozinha, name: "Cozinha", active: true },
      { id: recreacao, name: "Recreação", active: true },
      { id: financeiro, name: "Financeiro", active: true },
    ],
  });
  expect(retrato.summary).toEqual({ registered: 3, distributed: 1, undistributed: 2, withoutCoordinator: 3 });
  expect(retrato.people.map((pessoa) => pessoa.fullName)).toEqual(["Ana Lima", "Bruno Costa", "Carla Nunes"]);
  expect(retrato.people.find((pessoa) => pessoa.volunteerId === carla)?.participations).toHaveLength(2);
  expect(retrato.people.find((pessoa) => pessoa.volunteerId === ana)?.participations).toEqual([]);
  expect(retrato.teams.find((equipe) => equipe.id === financeiro)?.finance).toBe(true);
  expect(JSON.stringify(retrato)).not.toContain("occupied");
  expect(JSON.stringify(retrato)).not.toContain("capacity");

  const lista = rosterByDestination(edicao, [outra, brunoRemovido, carlaSala, carlaEquipe]);
  expect(lista.find((item) => item.id === sala)?.roster.map((membro) => membro.fullName)).toEqual(["Carla Nunes"]);
  expect(lista.find((item) => item.id === cozinha)).toBeUndefined();
  expect(lista.find((item) => item.id === recreacao)?.coordinator).toBeNull();
});

test("o lote do destino grava funções diferentes, reativa e exige substituição explícita", () => {
  expect(rosterSaveSchema.safeParse({
    members: [{ volunteerId: ana, participationFunction: "COORDINATOR" }, { volunteerId: bruno, participationFunction: "COORDINATOR" }],
    expectedRevision: "vazio",
  }).success).toBe(false);
  const destino = { kind: "team" as const, id: cozinha };
  const vazio = rosterRevision([], destino, edicao);
  expect(vazio).toBe("vazio");
  const dez = Array.from({ length: 10 }, (_, indice) => ({
    volunteerId: `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa${String(indice).padStart(2, "0")}`,
    participationFunction: indice === 0 ? "COORDINATOR" as const : (["SUPPORT", "MONITOR", "VOLUNTEER"] as const)[(indice - 1) % 3]!,
  }));
  const voluntariosDez = dez.map((item, indice) => ({ id: item.volunteerId, fullName: `Pessoa ${indice + 1} Lote` }));
  const lote = planRosterSave({
    editionId: edicao,
    destination: destino,
    members: dez,
    expectedRevision: vazio,
  }, { destinations: destinos, participations: [], volunteers: voluntariosDez });
  expect(lote).toMatchObject({ ok: true });
  if (lote.ok) {
    expect(lote.writes).toHaveLength(10);
    expect(lote.writes.filter((item) => item.kind === "create" && item.participationFunction === "COORDINATOR")).toHaveLength(1);
  }

  const brunoRemovido = linha({
    id: participacaoBruno,
    volunteerId: bruno,
    volunteerName: "Bruno Costa",
    participationFunction: "VOLUNTEER",
    teamId: cozinha,
    active: false,
  });
  const revisao = rosterRevision([anaCozinha, brunoRemovido], destino, edicao);
  expect(revisao.length).toBeLessThan(32);
  expect(revisao).not.toBe("vazio");
  const semTroca = planRosterSave({
    editionId: edicao,
    destination: destino,
    members: [
      { volunteerId: bruno, participationFunction: "COORDINATOR" },
      { volunteerId: carla, participationFunction: "MONITOR" },
    ],
    expectedRevision: revisao,
  }, { destinations: destinos, participations: [anaCozinha, brunoRemovido], volunteers: voluntarios });
  expect(semTroca).toMatchObject({ ok: false, status: 409 });

  const troca = planRosterSave({
    editionId: edicao,
    destination: destino,
    members: [
      { volunteerId: ana, participationFunction: "SUPPORT" },
      { volunteerId: bruno, participationFunction: "COORDINATOR" },
      { volunteerId: carla, participationFunction: "MONITOR" },
    ],
    replacement: { participationId: participacaoAna, participationFunction: "SUPPORT" },
    expectedRevision: revisao,
  }, { destinations: destinos, participations: [anaCozinha, brunoRemovido], volunteers: voluntarios });
  expect(troca).toEqual({
    ok: true,
    writes: [
      { kind: "replace-function", participationId: participacaoAna, participationFunction: "SUPPORT" },
      { kind: "create", volunteerId: carla, participationFunction: "MONITOR", classroomId: null, teamId: cozinha },
      { kind: "reactivate", participationId: participacaoBruno, participationFunction: "COORDINATOR" },
    ],
  });

  const conflito = planRosterSave({
    editionId: edicao,
    destination: destino,
    members: [{ volunteerId: ana, participationFunction: "COORDINATOR" }],
    expectedRevision: "vazio",
  }, { destinations: destinos, participations: [anaCozinha], volunteers: voluntarios });
  expect(conflito).toMatchObject({ ok: false, status: 409, message: expect.stringMatching(/outra pessoa/) });
});
