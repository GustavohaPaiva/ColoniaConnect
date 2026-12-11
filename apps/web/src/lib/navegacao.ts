import {
  Briefcase,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardCheck,
  Handshake,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  ListTodo,
  School,
  ShieldAlert,
  Trees,
  Users,
  UsersRound,
  Utensils,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { IdModulo } from "@/types/pagina";

export const navegacaoPorPapel: Record<string, IdModulo[]> = {
  COORDINATION: [
    "home",
    "children",
    "enrollment",
    "attendance",
    "kitchen",
    "occurrences",
    "schedule",
    "tasks",
    "finance",
    "sponsors",
    "people",
    "reports",
    "editControl",
  ],
  CLASS_COORDINATOR: [
    "home",
    "children",
    "enrollment",
    "attendance",
    "occurrences",
    "schedule",
    "tasks",
    "reports",
  ],
  KITCHEN: [
    "home",
    "kitchen",
    "attendance",
    "schedule",
    "tasks",
  ],
  PURCHASING: ["home", "finance", "attendance", "schedule", "tasks"],
  RECREATION: ["home", "attendance", "schedule", "tasks"],
  FINANCE: [
    "home",
    "finance",
    "sponsors",
    "attendance",
    "schedule",
    "tasks",
    "reports",
  ],
};

export const rotulosModulo: Record<IdModulo, string> = {
  home: "Painel",
  children: "Crianças",
  enrollment: "Turmas",
  attendance: "Chamada",
  kitchen: "Cozinha",
  occurrences: "Ocorrências",
  schedule: "Cronograma",
  tasks: "Tarefas",
  finance: "Financeiro",
  sponsors: "Patrocinadores",
  people: "Voluntários",
  reports: "Relatórios",
  password: "Senha",
  editControl: "Controle de Edição",
};

export const descricoesModulo: Record<IdModulo, string> = {
  home: "Uma visão do dia para cuidar de quem faz parte da colônia.",
  children:
    "Consulte os cadastros permanentes e registre matrículas na edição selecionada. A confirmação da participação acontece depois.",
  enrollment:
    "Visualize e acompanhe as turmas da Colônia de Férias e a situação das matrículas em cada edição.",
  attendance: "Registre as presenças e acompanhe a participação de cada turma.",
  kitchen:
    "Tudo para planejar as refeições e cuidar das necessidades alimentares.",
  occurrences:
    "Registre acontecimentos e acompanhe os cuidados de cada criança.",
  schedule:
    "Organize atividades, horários e os encontros que fazem o dia acontecer.",
  tasks: "Distribua responsabilidades e acompanhe cada entrega da equipe.",
  finance: "Acompanhe entradas, despesas e o saldo da sua edição.",
  sponsors:
    "Cultive parcerias e acompanhe os apoios que tornam a colônia possível.",
  people: "Consulte o cadastro permanente de quem colabora com a colônia.",
  reports:
    "Transforme os registros da colônia em informações para acompanhar e compartilhar.",
  password: "A sessão atual será encerrada depois da troca.",
  editControl: "Cadastre edições, defina a edição em uso nesta sessão e configure os dias de funcionamento.",
};

export const iconesModulo = {
  home: LayoutDashboard,
  children: Users,
  enrollment: School,
  attendance: ClipboardCheck,
  kitchen: Utensils,
  occurrences: ShieldAlert,
  schedule: CalendarDays,
  tasks: ListTodo,
  finance: Wallet,
  sponsors: Handshake,
  people: UsersRound,
  reports: ChartNoAxesCombined,
  password: KeyRound,
  editControl: ListChecks,
};

export type GrupoNavegacao = {
  id: "colonia" | "operacao" | "gestao";
  rotulo: string;
  icone: LucideIcon;
  itens: IdModulo[];
};

export const gruposNavegacao: GrupoNavegacao[] = [
  {
    id: "colonia",
    rotulo: "Colônia",
    icone: Trees,
    itens: ["children", "enrollment", "attendance", "kitchen"],
  },
  {
    id: "operacao",
    rotulo: "Operação",
    icone: ListChecks,
    itens: ["occurrences", "schedule", "tasks"],
  },
  {
    id: "gestao",
    rotulo: "Gestão",
    icone: Briefcase,
    itens: ["finance", "sponsors", "people", "reports", "editControl"],
  },
];
