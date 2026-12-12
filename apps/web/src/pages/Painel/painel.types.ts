export type AtividadeDia = {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string | null;
  notes: string | null;
  origin: "GENERAL" | "LOCAL";
  wholeEdition: boolean;
};

export type ProgramacaoDia = {
  activities: AtividadeDia[];
  conflicts: Array<{ general: { title: string; startTime: string; endTime: string | null }; local: { title: string; startTime: string; endTime: string | null } }>;
};

export type AtividadeFormulario = {
  date: string;
  title: string;
  startTime: string;
  endTime: string;
  notes: string;
};

export type AtribuicaoApresentacao = {
  id: string;
  date: string;
  kind: "MUSIC" | "THEATER" | "PRAYER";
  prayerMoment: "OPENING" | "BREAKFAST" | "LUNCH" | "AFTERNOON_SNACK" | null;
  classroomId: string | null;
  classroomName: string | null;
  freeResponsible: string | null;
};

export type TurmaPainel = {
  id: string;
  name: string;
  minAge: number | null;
};
