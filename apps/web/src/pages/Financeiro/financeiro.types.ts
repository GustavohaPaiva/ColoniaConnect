export type Caixa = { balance: string | null; entries: Array<Record<string, string | null>> };

export type LancamentoCaixa = { direction: string; amount: string; description: string; occurredOn: string; category: string };

export type CompraRealizada = { amount: string; description: string; occurredOn: string; notes: string };
