import type { Viewer } from "@colonia/shared";

const origemApi = import.meta.env.VITE_API_ORIGIN || "";

function buscarApi(caminho: string, opcoes?: RequestInit) {
  return fetch(`${origemApi}/api/v1${caminho}`, { ...opcoes, credentials: "include" });
}

export class ErroApi extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function requisitar<T>(caminho: string, opcoes: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
  const resposta = await buscarApi(caminho, {
    method: opcoes.method ?? (opcoes.body === undefined ? "GET" : "POST"),
    headers: { ...(opcoes.body === undefined ? {} : { "content-type": "application/json" }), ...opcoes.headers },
    body: opcoes.body === undefined ? undefined : JSON.stringify(opcoes.body),
  });
  if (resposta.status === 204) return undefined as T;
  const texto = await resposta.text();
  const dados = texto ? JSON.parse(texto) as { message?: string } : {};
  if (!resposta.ok) throw new ErroApi(resposta.status, dados.message ?? "Não foi possível concluir a solicitação.");
  return dados as T;
}

export async function baixar(caminho: string, nomeArquivo: string) {
  const resposta = await buscarApi(caminho);
  if (!resposta.ok) {
    const dados = await resposta.json().catch(() => ({ message: "Não foi possível exportar." }));
    throw new ErroApi(resposta.status, dados.message ?? "Não foi possível exportar.");
  }
  const url = URL.createObjectURL(await resposta.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = nomeArquivo;
  link.click();
  URL.revokeObjectURL(url);
}

export async function obterSessao(): Promise<Viewer | null> {
  const resposta = await buscarApi("/auth/me");
  if (resposta.status === 401) return null;
  if (!resposta.ok) throw new Error("Não foi possível conectar ao servidor.");
  return resposta.json();
}
