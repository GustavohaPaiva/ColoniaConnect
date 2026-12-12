import type { DiaryKind, DiaryRevisionAction } from "@colonia/shared";

export type RelatoResumo = {
  id: string;
  date: string;
  kind: DiaryKind;
  title: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
  withdrawnAt: string | null;
  editable: boolean;
  withdrawable: boolean;
  deletable: boolean;
};

export type RevisaoRelato = {
  id: string;
  action: DiaryRevisionAction;
  kind: DiaryKind;
  title: string;
  body: string;
  actorName: string;
  createdAt: string;
};

export type RelatoDetalhe = RelatoResumo & {
  body: string;
  revisions: RevisaoRelato[];
};

export type ListaDiario = {
  date: string;
  entries: RelatoResumo[];
};

export type RascunhoRelato = {
  kind: DiaryKind;
  title: string;
  body: string;
};
