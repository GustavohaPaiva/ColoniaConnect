import { expect, test } from "vitest";
import { rascunhoCopiaPermissoes } from "./copia-permissoes.js";
import { coordinationGrants, type AccessLink, type PermissionGrant } from "./permissions.js";

const salaA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const salaB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ator: AccessLink = { classroomId: null, teamId: null, classroomIds: [], teamIds: [] };
const alvoSemTurma: AccessLink = { classroomId: null, teamId: null, classroomIds: [], teamIds: [] };
const alvoComTurma: AccessLink = { classroomId: salaA, teamId: null, classroomIds: [salaA], teamIds: [] };

function concessao(permission: PermissionGrant["permission"], scope: PermissionGrant["scope"], classroomIds: string[] = []): PermissionGrant {
  return { permission, scope, classroomIds, teamIds: [] };
}

test("a cópia recalcula a abrangência própria e omite o que o alvo ou o teto não comportam", () => {
  const origem = [
    concessao("classrooms:read", "own"),
    concessao("children:read", "classrooms", [salaA, salaB, "cccccccc-cccc-4ccc-8ccc-cccccccccccc"]),
    concessao("finance:read", "all"),
  ];
  const teto = [
    concessao("classrooms:read", "all"),
    concessao("children:read", "classrooms", [salaA]),
  ];
  const semTurma = rascunhoCopiaPermissoes({
    sourceKind: "OPERATIONAL",
    sourceGrants: origem,
    actorGrants: teto,
    actorLink: ator,
    targetLink: alvoSemTurma,
    classroomIds: [salaA, salaB],
    teamIds: [],
  });
  expect(semTurma.grants).toEqual([concessao("children:read", "classrooms", [salaA])]);
  expect(semTurma.omitted.map((item) => item.permission).sort()).toEqual(["classrooms:read", "finance:read"]);

  const comTurma = rascunhoCopiaPermissoes({
    sourceKind: "OPERATIONAL",
    sourceGrants: origem,
    actorGrants: teto,
    actorLink: ator,
    targetLink: alvoComTurma,
    classroomIds: [salaA, salaB],
    teamIds: [],
  });
  expect(comTurma.grants).toEqual([
    concessao("classrooms:read", "own"),
    concessao("children:read", "classrooms", [salaA]),
  ]);
});

test("a coordenação geral não serve de modelo e a cópia não inventa credencial", () => {
  const recusa = rascunhoCopiaPermissoes({
    sourceKind: "COORDINATION",
    sourceGrants: coordinationGrants(),
    actorGrants: coordinationGrants(),
    actorLink: ator,
    targetLink: alvoComTurma,
    classroomIds: [salaA],
    teamIds: [],
  });
  expect(recusa.grants).toEqual([]);
  expect(recusa.omitted[0]?.reason).toMatch(/coordenação geral/);
  expect(JSON.stringify(recusa)).not.toMatch(/password|username|temporary/i);
});
