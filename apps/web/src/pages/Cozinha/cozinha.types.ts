export type DadosCozinha = {
  headcount?: Record<string, number | boolean | null>;
  restrictionSummary?: Array<{ label: string; children: number }>;
  distinctChildrenWithRestrictions?: number;
  classrooms?: Array<{ name: string; cards: Array<{ name: string; restrictions: Array<{ label: string; notes: string | null }> }> }>;
  menu?: { breakfast: string; lunch: string; afternoonSnack: string } | null;
  calls?: Array<Record<string, unknown>>;
};

export type CardapioDia = { breakfast: string; lunch: string; afternoonSnack: string };
