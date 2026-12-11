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
