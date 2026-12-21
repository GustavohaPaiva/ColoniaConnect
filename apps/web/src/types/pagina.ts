import type { ViewerEdition } from "@colonia/shared";

export type IdModulo = "home" | "children" | "enrollment" | "attendance" | "kitchen" | "occurrences" | "schedule" | "tasks" | "finance" | "sponsors" | "people" | "reports" | "password" | "editControl";

export type PropriedadesPagina = {
  edicao: ViewerEdition;
  dia: string;
  definirDia: (valor: string) => void;
  edicoes?: ViewerEdition[];
  aoEscolherEdicao?: (id: string) => void;
  aoAtualizarSessao?: () => Promise<unknown>;
  aoAvisar?: (texto: string) => void;
  coordenacaoGeral?: boolean;
};
