export const rotulosSituacaoEdicao = {
  DRAFT: "Em preparação",
  ACTIVE: "Ativa",
  CLOSED: "Encerrada",
} as const;

export const tonsSituacaoEdicao: Record<keyof typeof rotulosSituacaoEdicao, string> = {
  DRAFT: "border-[#ead7a4] bg-[#fbf6ea] text-[#8a6a12]",
  ACTIVE: "border-[#c7e6d6] bg-[#f3faf6] text-feedback-success",
  CLOSED: "border-[#e2e6eb] bg-[#f3f5f7] text-[#66707c]",
};
