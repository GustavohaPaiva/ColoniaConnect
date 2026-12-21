import type { ParticipationFunction } from "@colonia/shared";

export type MembroOrganizacao = {
  volunteerId: string;
  fullName: string;
  participationFunction: ParticipationFunction;
};

export type CoordenacaoOrganizacao = {
  volunteerId: string;
  fullName: string;
} | null;

export type TurmaOrganizacao = {
  id: string;
  name: string;
  minAge: number | null;
  maxAge: number | null;
  ageGroup: string;
  capacity: number;
  active: boolean;
  confirmed: number;
  reserved: number;
  waitlisted: number;
  occupied: number;
  coordinator: CoordenacaoOrganizacao;
  roster: MembroOrganizacao[];
};

export type EquipeOrganizacao = {
  id: string;
  name: string;
  active: boolean;
  members: number;
  coordinator: CoordenacaoOrganizacao;
  roster: MembroOrganizacao[];
};

export type TurmaInativa = {
  id: string;
  name: string;
  minAge: number | null;
  maxAge: number | null;
};

export type EquipeInativa = {
  id: string;
  name: string;
};

export type Organizacao = {
  classrooms: TurmaOrganizacao[];
  teams: EquipeOrganizacao[];
  inactiveClassrooms: TurmaInativa[];
  inactiveTeams: EquipeInativa[];
};

export type CorpoTurma = {
  name: string;
  minAge: number;
  maxAge: number;
  capacity: number;
};
