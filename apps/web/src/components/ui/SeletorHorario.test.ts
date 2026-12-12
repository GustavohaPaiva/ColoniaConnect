import { expect, test } from "vitest";
import { ajustarHorario, horarioValido, mascararHorario } from "./horarioSeletor";

test("o horário aceita digitação em 24 horas e avança em passos curtos", () => {
  expect(mascararHorario("0830")).toBe("08:30");
  expect(mascararHorario("8")).toBe("8");
  expect(mascararHorario("08:3")).toBe("08:3");
  expect(mascararHorario("08:305")).toBe("08:30");
  expect(horarioValido("08:30")).toBe(true);
  expect(horarioValido("23:59")).toBe(true);
  expect(horarioValido("24:00")).toBe(false);
  expect(horarioValido("08:60")).toBe(false);
  expect(horarioValido("8:30")).toBe(false);
  expect(ajustarHorario("08:50", 15)).toBe("09:05");
  expect(ajustarHorario("00:00", -5)).toBe("23:55");
  expect(ajustarHorario("", 60)).toBe("09:00");
  expect(ajustarHorario("23:00", 60)).toBe("00:00");
});
