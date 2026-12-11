export const LIMITE_PAGINA = 25;

export const rotulosSituacao = {
  ACTIVE: "Ativa",
  INACTIVE: "Encerrada",
  NONE: "Sem atribuição",
} as const;

export const tonsSituacao = {
  ACTIVE: "border-[#c7e6d6] bg-[#f3faf6] text-feedback-success",
  INACTIVE: "border-[#ead7a4] bg-[#fbf6ea] text-[#8a6a12]",
  NONE: "border-[#d5dee8] bg-[#f4f7fa] text-[#526780]",
} as const;

export const rotulosOrdenacao = {
  name_asc: "Nome A–Z",
  name_desc: "Nome Z–A",
  birth_asc: "Nascimento mais antigo",
  birth_desc: "Nascimento mais recente",
  created_desc: "Cadastro mais recente",
  created_asc: "Cadastro mais antigo",
} as const;

export const rotulosHistorico = {
  prior: "Já participou anteriormente",
  first: "Sem participação anterior",
} as const;
