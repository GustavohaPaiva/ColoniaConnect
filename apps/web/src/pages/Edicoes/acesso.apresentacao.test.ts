import { expect, test } from "vitest";
import type { PessoaAcesso } from "./acesso.api";
import { filtrarAcessos, filtrosAcessoIniciais, rotuloSituacaoAcesso, sugerirUsuario, textoParticipacoes } from "./acesso.apresentacao";

function pessoa(parcial: Partial<PessoaAcesso> & Pick<PessoaAcesso, "volunteerId" | "fullName">): PessoaAcesso {
  return {
    phone: null,
    username: null,
    hasAccount: false,
    userActive: false,
    mustChangePassword: false,
    access: null,
    participations: [],
    ...parcial,
  };
}

const ana = pessoa({
  volunteerId: "ana",
  fullName: "Ana Souza",
  username: "ana.souza",
  hasAccount: true,
  userActive: true,
  access: { active: true, kind: "OPERATIONAL" },
  participations: [
    { id: "1", active: true, participationFunction: "MONITOR", classroomId: "sala-10", classroomName: "10 anos", teamId: null, teamName: null },
    { id: "2", active: true, participationFunction: "VOLUNTEER", classroomId: null, classroomName: null, teamId: "cozinha", teamName: "Cozinha" },
  ],
});
const bruno = pessoa({ volunteerId: "bruno", fullName: "Bruno Lima", username: "bruno", hasAccount: true, userActive: true, access: { active: false, kind: "OPERATIONAL" } });
const carla = pessoa({ volunteerId: "carla", fullName: "Carla Dias" });

test("a busca e os filtros se combinam e o usuário sugerido segue o nome", () => {
  expect(sugerirUsuario("Álvaro dos Santos")).toBe("alvaro.santos");
  expect(textoParticipacoes(ana)).toBe("10 anos · Monitor, Cozinha · Voluntário");
  expect(rotuloSituacaoAcesso(bruno)).toBe("Acesso desabilitado");
  expect(rotuloSituacaoAcesso(carla)).toBe("Sem conta");
  const filtros = { ...filtrosAcessoIniciais, busca: "ana", acesso: "ativo" as const, classroomId: "sala-10", funcao: "MONITOR" as const };
  expect(filtrarAcessos([ana, bruno, carla], filtros).map((item) => item.volunteerId)).toEqual(["ana"]);
  expect(filtrarAcessos([ana], { ...filtrosAcessoIniciais, teamId: "cozinha", classroomId: "sala-10" })).toHaveLength(1);
  expect(filtrarAcessos([ana], { ...filtrosAcessoIniciais, teamId: "recreacao" })).toHaveLength(0);
});
