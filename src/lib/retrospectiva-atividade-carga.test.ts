import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  demo: vi.fn(),
  pessoa: vi.fn(),
  banco: vi.fn(),
  modelo: vi.fn(),
  configurado: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("./demo/mode", () => ({ demoRole: mocks.demo }));
vi.mock("./queries", () => ({ getMe: mocks.pessoa }));
vi.mock("./supabase/server", () => ({ createClient: mocks.banco }));
vi.mock("./ia/provider", () => ({
  chamarModelo: mocks.modelo,
  providerConfigurado: mocks.configurado,
}));
import { carregarAtividadeRetro } from "./retrospectiva-atividade-carga";

type Resposta = {
  data?: unknown[];
  count?: number | null;
  error?: string | null;
};

function bancoCom(respostas: Record<string, Resposta>) {
  const consultas: { tabela: string; chamadas: unknown[][] }[] = [];
  const from = (tabela: string) => {
    const chamadas: unknown[][] = [];
    consultas.push({ tabela, chamadas });
    const registrar =
      (metodo: string) =>
      (...args: unknown[]) => {
        chamadas.push([metodo, ...args]);
        return query;
      };
    const query = {
      select: registrar("select"),
      eq: registrar("eq"),
      gte: registrar("gte"),
      lte: registrar("lte"),
      order: registrar("order"),
      range: registrar("range"),
      then: (sim: (r: Resposta) => unknown) =>
        Promise.resolve(respostas[tabela]).then(sim),
    };
    return query;
  };
  mocks.banco.mockResolvedValue({ from });
  return consultas;
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-08T12:00:00Z"));
  vi.stubEnv("IA_BOLHA", "1");
  mocks.pessoa.mockResolvedValue({ id: "perfil-proprio" });
  mocks.configurado.mockReturnValue(true);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("atividade escopada da retrospectiva", () => {
  it("lê apenas o perfil e período da edição e entrega à IA somente ids e quantidades", async () => {
    const chamadas = bancoCom({
      ia_eventos: { count: 16 },
      material_leituras: { count: 6 },
      produto_eventos: {
        data: ["2026-11-03", "2026-11-10", "2026-11-18"].map((d) => ({
          created_at: d + "T15:00Z",
        })),
      },
    });
    const meta = {
      titulo: "Uma frase que só a jovem pode ler",
      atingidaEm: null,
    };
    mocks.modelo.mockResolvedValue({ ok: true, mensagem: { content: "meta" } });
    const retro = await carregarAtividadeRetro("2026-02-01", "2026-11-30", {
      metas: { total: 1, atingidas: 1, atingidasLista: [meta] },
    });
    expect(retro.destaque?.contexto).toContain(meta.titulo);
    expect(retro.liza?.chamada).toContain("16 mensagens");
    for (const q of chamadas) {
      expect(q.chamadas).toContainEqual(["eq", "profile_id", "perfil-proprio"]);
      expect(q.chamadas).toContainEqual([
        "lte",
        q.tabela === "material_leituras" ? "lido_em" : "created_at",
        "2026-12-01T02:59:59.999Z",
      ]);
    }
    expect(
      chamadas.find((q) => q.tabela === "ia_eventos")?.chamadas,
    ).toContainEqual(["eq", "tool", "mensagem"]);
    const instrucao = mocks.modelo.mock.calls[0][0][1].content;
    expect(JSON.parse(instrucao)).toEqual(
      expect.arrayContaining([
        { id: "meta", quantidade: 1 },
        { id: "semanas", quantidade: 3 },
      ]),
    );
    expect(instrucao).not.toMatch(/perfil-proprio|frase|2026/);
  });

  it("falhas isoladas e histórico expirado não viram inatividade ou erro de tela", async () => {
    const chamadas = bancoCom({
      ia_eventos: { count: null, error: "indisponível" },
      material_leituras: { count: 4 },
    });
    const retro = await carregarAtividadeRetro("2026-01-01", "2026-03-01", {});
    expect(retro.liza?.expressao).toBe("serena");
    expect(retro.destaque?.id).toBe("materiais");
    expect(chamadas.map((q) => q.tabela)).not.toContain("produto_eventos");
    expect(mocks.modelo).not.toHaveBeenCalled();
  });

  it("a demo e quem está sem sessão não consultam o banco nem o modelo", async () => {
    mocks.demo.mockResolvedValueOnce("mentorado");
    await carregarAtividadeRetro("2026-01-01", null, {});
    mocks.pessoa.mockResolvedValue(null);
    await carregarAtividadeRetro("2026-01-01", null, {});
    expect(mocks.banco).not.toHaveBeenCalled();
    expect(mocks.modelo).not.toHaveBeenCalled();
  });
});
