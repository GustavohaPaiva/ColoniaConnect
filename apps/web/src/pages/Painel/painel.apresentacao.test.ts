import { expect, test } from "vitest";
import { atribuicoesDoDia, diaOficialInicial, diasDaEdicao, diasOficiaisOrdenados, faixaDiasColonia, momentosOracaoDoDia, ordenarAtividades, relogioColonia, rotuloDiaColonia, selecionarDiaColonia, situacaoAtividade } from "./painel.apresentacao";

test("o dia inicial é hoje, o próximo dia da colônia ou o último que já passou", () => {
  expect(selecionarDiaColonia("2027-01-16", "2027-01-20", "2027-01-18")).toBe("2027-01-18");
  expect(selecionarDiaColonia("2027-01-16", "2027-01-20", "2027-01-01")).toBe("2027-01-16");
  expect(selecionarDiaColonia("2027-01-16", "2027-01-20", "2027-02-01")).toBe("2027-01-20");
  expect(selecionarDiaColonia("2027-01-20", "2027-01-16", "2027-01-18")).toBe("");
  expect(diasDaEdicao("2027-01-16", "2027-01-18")).toEqual(["2027-01-16", "2027-01-17", "2027-01-18"]);
});

test("a home lista só os dias oficiais, sem preencher o intervalo", () => {
  expect(diasOficiaisOrdenados(["2027-01-16", "2027-01-09", "2027-01-16", "nao-e-data"])).toEqual(["2027-01-09", "2027-01-16"]);
  expect(diasOficiaisOrdenados([])).toEqual([]);
  expect(diaOficialInicial(["2027-01-09", "2027-01-16"], "2027-01-09")).toBe("2027-01-09");
  expect(diaOficialInicial(["2027-01-09", "2027-01-16"], "2027-01-12")).toBe("2027-01-16");
  expect(diaOficialInicial(["2027-01-09", "2027-01-16"], "2027-01-20")).toBe("2027-01-16");
  expect(diaOficialInicial([], "2027-01-12")).toBe("");
});

test("música, teatro e orações acompanham somente o dia selecionado", () => {
  const itens = [
    { id: "m1", date: "2027-01-09", kind: "MUSIC", prayerMoment: null, classroomName: "6 anos", freeResponsible: null },
    { id: "m2", date: "2027-01-16", kind: "MUSIC", prayerMoment: null, classroomName: "8 anos", freeResponsible: null },
    { id: "t1", date: "2027-01-16", kind: "THEATER", prayerMoment: null, classroomName: "10 anos", freeResponsible: null },
    { id: "t2", date: "2027-01-09", kind: "THEATER", prayerMoment: null, classroomName: "Estágio", freeResponsible: null },
    { id: "p1", date: "2027-01-09", kind: "PRAYER", prayerMoment: "OPENING" as const, classroomName: null, freeResponsible: "Ana" },
    { id: "p2", date: "2027-01-16", kind: "PRAYER", prayerMoment: "LUNCH" as const, classroomName: "12 anos", freeResponsible: null },
  ];
  expect(atribuicoesDoDia(itens, "2027-01-16", "MUSIC").map((item) => item.id)).toEqual(["m2"]);
  expect(atribuicoesDoDia(itens, "2027-01-09", "THEATER").map((item) => item.id)).toEqual(["t2"]);
  expect(atribuicoesDoDia(itens, "2027-01-16", "THEATER").map((item) => item.classroomName)).toEqual(["10 anos"]);
  expect(atribuicoesDoDia(itens, "2027-01-09", "MUSIC").map((item) => item.id)).toEqual(["m1"]);
  expect(atribuicoesDoDia(itens, "", "MUSIC")).toEqual([]);
  const dezesseis = momentosOracaoDoDia(itens, "2027-01-16");
  expect(dezesseis.map((momento) => momento.rotulo)).toEqual(["Oração inicial", "Café da manhã", "Almoço", "Café da tarde"]);
  expect(dezesseis.find((momento) => momento.momento === "LUNCH")?.responsaveis.map((item) => item.classroomName)).toEqual(["12 anos"]);
  expect(dezesseis.filter((momento) => momento.momento !== "LUNCH").every((momento) => momento.responsaveis.length === 0)).toBe(true);
  expect(momentosOracaoDoDia(itens, "2027-01-09").find((momento) => momento.momento === "OPENING")?.responsaveis.map((item) => item.freeResponsible)).toEqual(["Ana"]);
  expect(momentosOracaoDoDia(itens, "2027-01-09").find((momento) => momento.momento === "LUNCH")?.responsaveis).toEqual([]);
  expect(momentosOracaoDoDia(itens, "")).toEqual([]);
});

test("o rótulo usa o dia da semana da data civil, no fuso de São Paulo", () => {
  expect(rotuloDiaColonia("2026-12-07")).toMatchObject({ semana: "Segunda", data: "07/12", dia: "7", mes: "dez", acessivel: "segunda-feira, 07/12/2026" });
  expect(rotuloDiaColonia("2027-01-16")?.semana).toBe("Sábado");
  expect(rotuloDiaColonia("2027-13-40")).toBeNull();
});

test("a faixa distingue os dias da colônia dos intervalos sem funcionamento", () => {
  const faixa = faixaDiasColonia(["2027-01-10", "2027-01-09", "2027-01-16"]);
  expect(faixa.filter((item) => item.disponivel).map((item) => item.iso)).toEqual(["2027-01-09", "2027-01-10", "2027-01-16"]);
  expect(faixa.find((item) => item.iso === "2027-01-11")?.disponivel).toBe(false);
  expect(faixaDiasColonia(["2027-01-09", "2027-01-10"]).every((item) => item.disponivel)).toBe(true);
  expect(faixaDiasColonia([])).toEqual([]);
  expect(faixaDiasColonia(["nao-e-data"])).toEqual([]);
});

test("o relógio da colônia usa o horário de São Paulo", () => {
  expect(relogioColonia(new Date("2026-12-12T15:04:00.000Z"))).toEqual({ dia: "2026-12-12", hora: "12:04" });
  expect(relogioColonia(new Date("2026-12-12T02:30:00.000Z"))).toEqual({ dia: "2026-12-11", hora: "23:30" });
});

test("a situação só aparece no dia corrente, quando o horário permite", () => {
  const momento = { dia: "2026-12-12", hora: "10:00" };
  expect(situacaoAtividade({ date: "2026-12-12", startTime: "11:00", endTime: "12:00" }, momento)).toBe("futura");
  expect(situacaoAtividade({ date: "2026-12-12", startTime: "09:00", endTime: "10:30" }, momento)).toBe("andamento");
  expect(situacaoAtividade({ date: "2026-12-12", startTime: "10:00", endTime: "10:01" }, momento)).toBe("andamento");
  expect(situacaoAtividade({ date: "2026-12-12", startTime: "09:00", endTime: "10:00" }, momento)).toBeNull();
  expect(situacaoAtividade({ date: "2026-12-12", startTime: "09:00", endTime: null }, momento)).toBeNull();
  expect(situacaoAtividade({ date: "2026-12-12", startTime: "10:30", endTime: null }, momento)).toBe("futura");
  expect(situacaoAtividade({ date: "2026-12-13", startTime: "09:00", endTime: "10:00" }, momento)).toBeNull();
  expect(situacaoAtividade({ date: "2026-12-11", startTime: "09:00", endTime: "18:00" }, momento)).toBeNull();
});

test("as atividades ficam em ordem cronológica", () => {
  const ordenadas = ordenarAtividades([
    { id: "c", title: "Lanche", startTime: "10:00", endTime: "10:20" },
    { id: "b", title: "Roda", startTime: "09:00", endTime: null },
    { id: "a", title: "Chegada", startTime: "09:00", endTime: "09:20" },
  ]);
  expect(ordenadas.map((item) => item.id)).toEqual(["a", "b", "c"]);
});
