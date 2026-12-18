export type SituacaoMatricula = "WAITLISTED" | "RESERVED" | "CONFIRMED" | "CANCELLED";

export type TurmaInscricao = {
  id: string;
  name: string;
  ageGroup: string;
  capacity: number;
  minAge: number | null;
  maxAge: number | null;
  confirmed: number;
  reserved: number;
  waitlisted: number;
  active: boolean;
};

export type CriancaTurma = {
  enrollmentId: string;
  childId: string;
  fullName: string;
  age: number;
  status: SituacaoMatricula;
  registeredAt: string;
};

export type ResponsavelTurma = {
  volunteerId: string;
  name: string;
  role: string;
};

export type DetalheTurma = TurmaInscricao & {
  children: CriancaTurma[];
  childrenTruncated: boolean;
  staff: ResponsavelTurma[];
};
