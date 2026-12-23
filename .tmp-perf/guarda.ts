export function exigirBancoLocal(urlTexto = process.env.DATABASE_URL ?? "") {
  const url = new URL(urlTexto);
  if (url.hostname !== "127.0.0.1" || url.port !== "55432" || url.pathname !== "/colonia_audit") {
    throw new Error(`Banco recusado: ${url.hostname}:${url.port}${url.pathname}`);
  }
  return urlTexto;
}
