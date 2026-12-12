export type StatusPresenca = "PRESENT" | "ABSENT" | null;

export type CriancaChamada = {
  enrollmentId: string;
  name: string;
  status: StatusPresenca;
};

export type EventoChamada = {
  action: string;
  justification: string | null;
  at: string;
  actor: string;
};

export type ChamadaTurma = {
  id: string;
  name: string;
  capacity: number;
  closed: boolean;
  present: number;
  absent: number;
  unmarked: number;
  complete: boolean;
  concluded: boolean;
  inconsistent: boolean;
  children: CriancaChamada[];
  events: EventoChamada[];
};

export type RespostaChamadas = {
  date: string;
  calls: ChamadaTurma[];
  visitors: number | null;
};

export type PessoaEquipe = {
  volunteerId: string;
  name: string;
  role: string;
  team: string | null;
  classroom: string | null;
  status: StatusPresenca;
};

export type RespostaEquipe = {
  date: string;
  present: number;
  unmarked: number;
  people: PessoaEquipe[];
};
