export type EdicaoResumo = {
  id: string;
  name: string;
  year: number;
  status: "DRAFT" | "ACTIVE" | "CLOSED";
  startDate: string;
  endDate: string;
  ageReferenceDate: string;
  operatingDays: string[];
  counts: {
    enrollments: number;
    classrooms: number;
    activities: number;
  };
};

export type EdicaoDetalhe = {
  id: string;
  name: string;
  year: number;
  status: "DRAFT" | "ACTIVE" | "CLOSED";
  startDate: string;
  endDate: string;
  ageReferenceDate: string;
  operatingDays: string[];
  canDelete: boolean;
  deleteBlockedReason: string | null;
};
