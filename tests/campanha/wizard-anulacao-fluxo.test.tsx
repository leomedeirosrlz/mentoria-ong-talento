// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AnistiaDuplaPage from "@/app/(app)/campanha/anistia/[duplaId]/page";
import { getCampanhaAnistiaStatus } from "@/lib/queries-campanha";
import { montar } from "../dom";

const estado = vi.hoisted(() => ({
  me: {
    id: "p-mentor",
    role: "mentor_dpp",
    papeis: ["mentor_dpp"],
  },
  mentorDuplaId: "p-mentor",
  campanha: {
    id: "camp-1",
    inicio: "2026-12-01",
    fim: "2026-12-20",
    ativa: true,
    d0_em: "2026-12-01T03:00:00Z",
    entrega_liberada_em: null,
    regra_versao: "v1",
    superficies: { equipe: true, jovem: true, estudio3d: true },
    ultima_consolidacao_em: null,
  },
  previa: {
    numeros: [2, 3],
    quantidade: 2,
    s0: 2,
  },
  rpcStatus: {
    data: { status: "nenhuma", anulada_em: null } as unknown,
    error: null as { message: string } | null,
  },
  chamadasRpc: [] as { fn: string; args: unknown }[],
  consultasTabelas: [] as string[],
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

vi.mock("@/lib/demo/mode", () => ({
  demoRole: async () => null,
  demoAtivo: async () => false,
}));

vi.mock("@/lib/queries", () => ({
  getMe: async () => estado.me,
  getDupla: async (id: string) => ({
    id,
    turma: "T1 · 2026/2027",
    cronograma_id: "cron-1",
    status: "ativa",
    iniciada_em: null,
    trilha: "dpp",
    mentor: { id: estado.mentorDuplaId },
    mentorado: { id: "m-1", nome: "Ana Beatriz Souza" },
    supervisor: null,
    encontros: [],
    planos: [],
    recessos: [],
    encaminhamentos: [],
    notas: [],
    regularizacao: null,
  }),
  getCicloEventos: async () => [
    { cronograma_id: "cron-1", tipo: "encontro", numero: 2, data: "2026-12-08" },
    { cronograma_id: "cron-1", tipo: "encontro", numero: 3, data: "2026-12-15" },
  ],
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (tabela: string) => {
      estado.consultasTabelas.push(tabela);
      const b: Record<string, unknown> = {};
      b.select = () => b;
      b.eq = () => b;
      b.not = () => b;
      b.order = () => b;
      b.limit = () => b;
      b.then = (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) =>
        Promise.resolve({
          data: tabela === "campanhas" ? [estado.campanha] : [],
          error: null,
        }).then(res, rej);
      return b;
    },
    rpc: async (fn: string, args: unknown) => {
      estado.chamadasRpc.push({ fn, args });
      if (fn === "campanha_anistia_previa") {
        return { data: [estado.previa], error: null };
      }
      if (fn === "campanha_anistia_status") {
        return estado.rpcStatus;
      }
      if (fn === "campanha_anistia_existe") {
        throw new Error("campanha_anistia_existe não deve ser usada pelo wizard");
      }
      return { data: [], error: null };
    },
  }),
}));

let desmontarAtual: (() => void) | null = null;

afterEach(() => {
  desmontarAtual?.();
  desmontarAtual = null;
});

beforeEach(() => {
  estado.me = { id: "p-mentor", role: "mentor_dpp", papeis: ["mentor_dpp"] };
  estado.mentorDuplaId = "p-mentor";
  estado.rpcStatus = {
    data: { status: "nenhuma", anulada_em: null },
    error: null,
  };
  estado.chamadasRpc = [];
  estado.consultasTabelas = [];
});

describe("Regressão loader → página → client → wizard via campanha_anistia_status", () => {
  it("mentor estável com status anulada abre o wizard bloqueado com data e sem texto livre/motivo", async () => {
    estado.rpcStatus = {
      data: {
        status: "anulada",
        anulada_em: "2026-12-06T14:00:00-03:00",
        // campo estranho não deve vazar para a UI
        anulada_motivo: "Motivo interno confidencial",
      },
      error: null,
    };

    const elemento = await AnistiaDuplaPage({
      params: Promise.resolve({ duplaId: "dupla-1" }),
    });
    const m = montar(elemento);
    desmontarAtual = m.desmontar;

    const wizard = m.alvo.querySelector('[data-campanha-wizard="regularizacao"]');
    expect(wizard?.getAttribute("data-wizard-estado")).toBe("bloqueado-anulacao");
    expect(m.alvo.textContent).toContain("Regularização bloqueada");
    expect(m.alvo.textContent).toContain("06/12");
    expect(m.alvo.textContent).not.toContain("Motivo interno confidencial");
    expect(m.alvo.textContent).not.toContain("Observação registrada:");
    expect(m.alvo.querySelector('[role="checkbox"]')).toBeNull();
    expect(m.alvo.textContent).not.toContain("Confirmar regularização");
    expect(estado.chamadasRpc).toContainEqual({
      fn: "campanha_anistia_status",
      args: { p_dupla: "dupla-1" },
    });
    expect(estado.consultasTabelas).not.toContain("campanha_anistias_participante");
    expect(estado.consultasTabelas).not.toContain("campanha_anistias_coordenacao");
  });

  it("mentor substituto após troca de mentor também recebe bloqueio por anulação da dupla", async () => {
    estado.me = { id: "p-mentor-novo", role: "mentor_dpp", papeis: ["mentor_dpp"] };
    estado.mentorDuplaId = "p-mentor-novo";
    estado.rpcStatus = {
      data: { status: "anulada", anulada_em: "2026-12-05T10:30:00-03:00" },
      error: null,
    };

    const elemento = await AnistiaDuplaPage({
      params: Promise.resolve({ duplaId: "dupla-1" }),
    });
    const m = montar(elemento);
    desmontarAtual = m.desmontar;

    const wizard = m.alvo.querySelector('[data-campanha-wizard="regularizacao"]');
    expect(wizard?.getAttribute("data-wizard-estado")).toBe("bloqueado-anulacao");
    expect(m.alvo.textContent).toContain("Regularização bloqueada");
    expect(m.alvo.textContent).toContain("05/12");
    expect(m.alvo.querySelector('[role="checkbox"]')).toBeNull();
  });

  it("coordenação vê bloqueio com data da anulação sem expor observação/texto livre", async () => {
    estado.me = { id: "p-coord", role: "coordenacao", papeis: ["coordenacao"] };
    estado.mentorDuplaId = "p-outro-mentor";
    estado.rpcStatus = {
      data: {
        status: "anulada",
        anulada_em: "2026-12-06T14:00:00-03:00",
      },
      error: null,
    };

    const elemento = await AnistiaDuplaPage({
      params: Promise.resolve({ duplaId: "dupla-1" }),
    });
    const m = montar(elemento);
    desmontarAtual = m.desmontar;

    const wizard = m.alvo.querySelector('[data-campanha-wizard="regularizacao"]');
    expect(wizard?.getAttribute("data-wizard-estado")).toBe("bloqueado-anulacao");
    expect(m.alvo.textContent).toContain("06/12");
    expect(m.alvo.textContent).not.toContain("Observação registrada:");
  });

  it("regularização viva e ausência (nenhuma) NÃO bloqueiam como anulação", async () => {
    for (const status of ["viva", "nenhuma"] as const) {
      estado.rpcStatus = {
        data: { status, anulada_em: null },
        error: null,
      };

      const elemento = await AnistiaDuplaPage({
        params: Promise.resolve({ duplaId: "dupla-1" }),
      });
      const m = montar(elemento);
      desmontarAtual = m.desmontar;

      const wizard = m.alvo.querySelector('[data-campanha-wizard="regularizacao"]');
      expect(wizard?.getAttribute("data-wizard-estado")).toBeNull();
      expect(wizard?.getAttribute("data-wizard-etapa")).toBe("1");
      expect(m.alvo.textContent).not.toContain("Regularização bloqueada");
      expect(m.alvo.querySelectorAll('[role="checkbox"]')).toHaveLength(2);
      m.desmontar();
      desmontarAtual = null;
    }
  });

  it("erro da RPC ou payload malformado falha fechado sem abrir wizard nem prometer envio", async () => {
    estado.rpcStatus = {
      data: null,
      error: { message: "Falha de permissão" },
    };
    await expect(getCampanhaAnistiaStatus("dupla-1")).rejects.toMatchObject({
      message: "Falha de permissão",
    });
    await expect(
      AnistiaDuplaPage({ params: Promise.resolve({ duplaId: "dupla-1" }) })
    ).rejects.toThrow("NOT_FOUND");

    for (const payloadRuim of [
      null,
      [],
      "anulada",
      {},
      { status: "invalido" },
      { status: "anulada", anulada_em: 123 },
    ]) {
      estado.rpcStatus = { data: payloadRuim, error: null };
      await expect(getCampanhaAnistiaStatus("dupla-1")).rejects.toThrow();
      await expect(
        AnistiaDuplaPage({ params: Promise.resolve({ duplaId: "dupla-1" }) })
      ).rejects.toThrow("NOT_FOUND");
    }
  });
});
