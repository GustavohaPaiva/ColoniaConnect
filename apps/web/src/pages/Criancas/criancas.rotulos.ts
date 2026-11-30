import { CLASSROOM_BANDS } from "@colonia/shared";

export const LIMITE_PAGINA = 25;

export const rotulosSituacao = {
  NONE: "Sem matrícula",
  WAITLISTED: "Aguardando confirmação",
  RESERVED: "Vaga reservada",
  CONFIRMED: "Confirmada",
  CANCELLED: "Cancelada",
} as const;

export const tonsSituacao: Record<keyof typeof rotulosSituacao, string> = {
  NONE: "border-[#d5dee8] bg-[#f4f7fa] text-[#526780]",
  WAITLISTED: "border-[#ead7a4] bg-[#fbf6ea] text-[#8a6a12]",
  RESERVED: "border-[#c5daf0] bg-secondary text-brand-dark",
  CONFIRMED: "border-[#c7e6d6] bg-[#f3faf6] text-feedback-success",
  CANCELLED: "border-[#f0d0d3] bg-[#fdf6f6] text-feedback-error",
};

export const rotulosOrdenacao = {
  name_asc: "Nome A–Z",
  name_desc: "Nome Z–A",
  age_asc: "Idade crescente",
  age_desc: "Idade decrescente",
  registered_desc: "Cadastro mais recente",
  registered_asc: "Cadastro mais antigo",
} as const;

export const rotulosHistorico = {
  prior: "Já participou anteriormente",
  first: "Primeira participação",
} as const;

export const rotulosFaixa = CLASSROOM_BANDS.map((faixa) => ({ valor: faixa.ageGroup, rotulo: faixa.name, minAge: faixa.minAge, maxAge: faixa.maxAge }));

export const rotulosEscopo = {
  DIETARY: "Restrição alimentar",
  FOOD_ALLERGY: "Alergia alimentar",
  OTHER_ALLERGY: "Outra alergia",
} as const;
