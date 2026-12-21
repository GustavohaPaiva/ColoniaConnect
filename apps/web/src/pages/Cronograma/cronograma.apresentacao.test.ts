import { expect, test } from "vitest";
import { diaDoCronograma, diasDoCronograma, opcoesDiaCronograma } from "./cronograma.apresentacao";

test("o cronograma lista somente os dias configurados, em ordem", () => {
  expect(diasDoCronograma(["2027-01-12", "2027-01-11", "2027-01-11"])).toEqual(["2027-01-11", "2027-01-12"]);
  expect(diaDoCronograma(["2027-01-11", "2027-01-16"], "2027-01-13")).toBe("2027-01-11");
  expect(diaDoCronograma(["2027-01-11", "2027-01-16"], "2027-01-16")).toBe("2027-01-16");
  expect(diaDoCronograma([], "2027-01-16")).toBe("");
  expect(opcoesDiaCronograma(["2027-01-11"]).map((item) => item.valor)).toEqual(["2027-01-11"]);
});
