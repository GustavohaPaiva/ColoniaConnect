import type { VolunteerRegistryItem } from "@colonia/shared";

export type FiltrosVoluntarios = {
  role: string;
  teamId: string;
  status: "" | "ACTIVE" | "INACTIVE" | "NONE";
  history: "" | "prior" | "first";
  sort: "name_asc" | "name_desc" | "birth_asc" | "birth_desc" | "created_asc" | "created_desc";
};

export const filtrosIniciais: FiltrosVoluntarios = {
  role: "",
  teamId: "",
  status: "",
  history: "",
  sort: "name_asc",
};

export type CartaoVoluntario = VolunteerRegistryItem;

export type EquipeVoluntario = { id: string; name: string; active?: boolean };

export type FormularioVoluntario = {
  fullName: string;
  birthDate: string;
  phone: string;
  street: string;
  number: string;
  neighborhood: string;
  emergencyName: string;
  emergencyRelationship: string;
  emergencyPhone: string;
};

export const formularioVazio: FormularioVoluntario = {
  fullName: "",
  birthDate: "",
  phone: "",
  street: "",
  number: "",
  neighborhood: "",
  emergencyName: "",
  emergencyRelationship: "",
  emergencyPhone: "",
};
