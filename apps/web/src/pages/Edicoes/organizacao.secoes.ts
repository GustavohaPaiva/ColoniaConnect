export type SecaoOrganizacao = "turmas" | "distribuicao" | "usuarios";

export type EstadoSecoesOrganizacao = Record<SecaoOrganizacao, boolean>;

export function estadoInicialSecoes(mobile: boolean): EstadoSecoesOrganizacao {
  return {
    turmas: true,
    distribuicao: !mobile,
    usuarios: !mobile,
  };
}

export function chaveSecoesOrganizacao(edicaoId: string) {
  return `colonia.organizacao.secoes.${edicaoId}`;
}

export function lerEstadoSecoes(bruto: string | null, mobile: boolean): EstadoSecoesOrganizacao {
  const inicial = estadoInicialSecoes(mobile);
  if (!bruto) return inicial;
  try {
    const lido = JSON.parse(bruto) as Partial<EstadoSecoesOrganizacao>;
    return {
      turmas: typeof lido.turmas === "boolean" ? lido.turmas : inicial.turmas,
      distribuicao: typeof lido.distribuicao === "boolean" ? lido.distribuicao : inicial.distribuicao,
      usuarios: typeof lido.usuarios === "boolean" ? lido.usuarios : inicial.usuarios,
    };
  } catch {
    return inicial;
  }
}
