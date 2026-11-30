/// <reference types="vite/client" />

function baseAtual() {
  const valor = import.meta.env.BASE_URL || "/";
  return valor.endsWith("/") ? valor : `${valor}/`;
}

function prefixoDe(base: string) {
  return base.endsWith("/") ? base.slice(0, -1) : base;
}

export function caminhoInterno(pathname: string, base = baseAtual()) {
  const prefixo = prefixoDe(base);
  if (!prefixo) return pathname || "/";
  if (pathname === prefixo || pathname === `${prefixo}/`) return "/";
  if (pathname.startsWith(`${prefixo}/`)) return pathname.slice(prefixo.length) || "/";
  return pathname || "/";
}

export function caminhoPublicado(caminho: string, base = baseAtual()) {
  if (!caminho.startsWith("/")) return caminho;
  return `${prefixoDe(base)}${caminho}`;
}
