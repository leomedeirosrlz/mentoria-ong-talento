// Composição da home staff+especialista: coordenação/supervisor híbridos
// recebem o mural já aberto, como o ramo de mentor comum.

import { isValidElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

const estado = vi.hoisted(() => ({ me: null as Profile | null }));
const alvo = vi.hoisted(() => ({ demandas: vi.fn(() => null) }));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: vi.fn(() => undefined) })),
}));
vi.mock("@/lib/queries", () => ({
  getCicloEventos: vi.fn(async () => []),
  getComunicados: vi.fn(async () => []),
  getContagemPessoas: vi.fn(async () => ({})),
  getCronogramas: vi.fn(async () => []),
  getDuplas: vi.fn(async () => []),
  getEspecialistaEventos: vi.fn(async () => []),
  getMateriais: vi.fn(async () => []),
  getMe: vi.fn(async () => estado.me),
  getMinhasDuplas: vi.fn(async () => []),
}));
vi.mock("@/lib/interacoes", () => ({
  getUltimasInteracoes: vi.fn(async () => []),
}));
vi.mock("@/lib/queries-especialista", () => ({
  getMinhaGrade: vi.fn(async () => []),
  getPropostasMap: vi.fn(async () => ({})),
  getSlotsLivres: vi.fn(async () => []),
  getSolicitacoesVisiveis: vi.fn(async () => []),
}));
vi.mock("@/lib/queries-assinaturas", () => ({
  getMinhaAssinaturaTermo: vi.fn(async () => ({ status: "assinado" })),
}));
vi.mock("@/lib/queries-encerramento", () => ({
  getEncerramentosPendentes: vi.fn(async () => []),
}));
vi.mock("@/lib/queries-chamados", () => ({
  getChamados: vi.fn(async () => { throw new Error("ramo staff não busca chamados de mentor") }),
}));
vi.mock("@/lib/ciclo", () => ({ duplasOpcoesChamado: vi.fn(() => []) }));
vi.mock("@/lib/turma-contexto", () => ({
  TURMA_FOCO_COOKIE: "turma-foco",
  resolveTurmaFoco: vi.fn(() => ({ turma: null, origem: "padrao", cronogramas: [] })),
  turmasDisponiveis: vi.fn(() => []),
}));
vi.mock("@/lib/turma", () => ({ turmaDaDupla: vi.fn(() => null) }));
vi.mock("@/components/dashboard-coordenacao", () => ({ DashboardCoordenacao: () => null }));
vi.mock("@/components/turma-contexto-select", () => ({
  TurmaContextoSelect: () => null,
  TurmaFocoSync: () => null,
}));
vi.mock("@/components/turma-hub", () => ({
  FaixaTurmaEscopo: () => null,
  FaixaTurmaFoco: () => null,
  TurmaHub: () => null,
}));
vi.mock("@/components/demandas-especialista", () => ({ DemandasEspecialista: alvo.demandas }));
vi.mock("@/components/meus-chamados-card", () => ({ MeusChamadosCard: () => null }));
vi.mock("@/components/mentor-home", () => ({ MentorHome: () => null }));
vi.mock("@/components/termo-banner", () => ({ TermoBanner: () => null }));
vi.mock("@/components/avisos-section", () => ({ AvisosSection: () => null }));

import HomePage from "@/app/(app)/(home)/page";

function propsDemandas(node: ReactNode): Record<string, unknown> | null {
  if (Array.isArray(node)) {
    for (const filho of node) {
      const achado = propsDemandas(filho);
      if (achado) return achado;
    }
    return null;
  }
  if (!isValidElement(node)) return null;
  if (node.type === alvo.demandas) return node.props as Record<string, unknown>;
  const children = (node.props as { children?: ReactNode }).children;
  return children ? propsDemandas(children) : null;
}

async function montarHomeStaff(role: "coordenacao" | "supervisor") {
  estado.me = {
    id: `p-${role}`,
    user_id: `u-${role}`,
    nome: `Staff ${role}`,
    nome_social: null,
    email: `${role}@test.dev`,
    role,
    papeis: [role, "mentor_especialista"],
    ativo: true,
    onboarded_em: "2026-01-10T12:00:00Z",
    voluntario: true,
  } as unknown as Profile;
  const tree = await HomePage({ searchParams: Promise.resolve({}) });
  return propsDemandas(tree);
}

describe("mural da home staff+especialista", () => {
  it("coordenação híbrida recebe o mural inicialmente aberto", async () => {
    const props = await montarHomeStaff("coordenacao");
    expect(props).toBeTruthy();
    expect(props?.inicialAberto).toBe(true);
  });

  it("supervisor híbrido recebe o mural inicialmente aberto", async () => {
    const props = await montarHomeStaff("supervisor");
    expect(props).toBeTruthy();
    expect(props?.inicialAberto).toBe(true);
  });
});
