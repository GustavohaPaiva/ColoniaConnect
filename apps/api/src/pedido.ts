import { AsyncLocalStorage } from "node:async_hooks";
import type { Actor } from "./access.js";
import type { EntradaAcesso } from "./acesso-edicao.js";

export type PedidoContexto = {
  actorCarregado: boolean;
  actor: Actor | null;
  acessos: Map<string, EntradaAcesso | null>;
  coordenacaoAtiva?: boolean;
};

export const pedidoAtual = new AsyncLocalStorage<PedidoContexto>();

export function iniciarPedido() {
  pedidoAtual.enterWith({
    actorCarregado: false,
    actor: null,
    acessos: new Map(),
  });
}

export function contextoPedido() {
  return pedidoAtual.getStore();
}

export function chaveAcesso(volunteerId: string, editionId: string) {
  return `${volunteerId}:${editionId}`;
}
