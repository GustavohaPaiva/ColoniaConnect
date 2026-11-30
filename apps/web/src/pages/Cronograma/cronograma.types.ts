export type ProgramacaoDia = {
  activities: Array<Record<string, unknown>>;
  conflicts: Array<{ general: { title: string; startTime: string; endTime: string }; local: { title: string; startTime: string; endTime: string } }>;
};

export type TurmaCronograma = { id: string; name: string };

export type NovaAtividade = {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  wholeEdition: boolean;
  classroomIds: string[];
};
