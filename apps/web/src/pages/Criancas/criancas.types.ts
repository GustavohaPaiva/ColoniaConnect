export type CriancaResumo = {
  enrollmentId: string;
  status: string;
  registeredAt: string;
  childId: string;
  fullName: string;
  birthDate: string;
  age: number;
  classroom: { id: string; name: string } | null;
};

export type CorrespondenciaCrianca = { id: string; fullName: string; birthDate: string; reasons: string[] };
export type CriancaCriada = { childId: string };

export type InscricaoCrianca = {
  existingChildId?: string;
  fullName: string;
  birthDate: string;
  address?: { street: string; neighborhood: string; number: string };
  neuro?: { neuroatypical: boolean; condition: string | null; notes: string | null };
  guardian: { fullName: string; relationship: string; phone: string; secondaryPhone?: string };
};

export type PreviaCrianca = {
  fullName: string;
  birthDate: string;
  guardianNames: string[];
};

export type TurmaCrianca = { id: string; name: string; ageGroup: string; minAge: number | null; maxAge: number | null; active?: boolean };

export type TermoRestricao = { id: string; label: string; scope: "DIETARY" | "FOOD_ALLERGY" | "OTHER_ALLERGY" };

export type CuidadosCrianca = {
  fullName?: string;
  address?: { street: string | null; neighborhood: string | null; number: string | null };
  neuro?: { neuroatypical: boolean; condition: string | null; notes: string | null };
  guardian?: { id?: string; fullName: string; relationship: string; phone: string; secondaryPhone?: string | null };
  medications?: Array<{ id?: string; name: string; dose: string; period: string; schedule: string; instructions: string; removed?: boolean }>;
  restrictions?: Array<{ id?: string; scope: TermoRestricao["scope"]; termId: string | null; originalText: string | null; notes: string | null; removed?: boolean }>;
};

export type CriancaDetalhe = {
  id: string;
  fullName: string;
  birthDate: string;
  age: number;
  address?: { street: string | null; neighborhood: string | null; number: string | null };
  neuroatypical?: boolean | null;
  neuroCondition?: string | null;
  neuroNotes?: string | null;
  guardians: Array<{ id: string; fullName: string; relationship: string; phone: string; secondaryPhone?: string | null }>;
  medications: Array<{ id: string; name: string; dose: string; period: string; schedule: string; instructions: string }>;
  restrictions: Array<{ id: string; label: string; notes: string | null; scope?: TermoRestricao["scope"]; termId?: string | null; originalText?: string | null }>;
  history: Array<{
    enrollmentId: string;
    edition: { id: string; name: string; year: number };
    classroomId: string | null;
    classroom: string | null;
    status: string;
    attendance: unknown[] | number;
    occurrences: Array<{ id: string; type: string; level: string; status: string; createdAt: string; description: string; alertCoordination?: boolean; author?: string | null }>;
  }>;
};

export type SituacaoCartao = "NONE" | "WAITLISTED" | "RESERVED" | "CONFIRMED" | "CANCELLED";

export type CartaoCrianca = {
  childId: string;
  fullName: string;
  age: number;
  status: SituacaoCartao;
  classroomName: string | null;
  participouAntes: boolean;
};

export type FiltrosCriancas = {
  status: "" | "NONE" | "WAITLISTED" | "RESERVED" | "CONFIRMED" | "CANCELLED";
  ageMin: string;
  ageMax: string;
  ageGroup: string;
  classroomId: string;
  history: "" | "prior" | "first";
  sort: "name_asc" | "name_desc" | "age_asc" | "age_desc" | "registered_asc" | "registered_desc";
};

export const filtrosIniciais: FiltrosCriancas = {
  status: "",
  ageMin: "",
  ageMax: "",
  ageGroup: "",
  classroomId: "",
  history: "",
  sort: "name_asc",
};
