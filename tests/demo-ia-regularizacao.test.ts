// Vitrine da demo: o card de regularização sai pelo mesmo projetor da
// rota real e só pra persona cujo wizard demo existe (mentor DPP, dupla
// de exemplo). Outra persona nunca recebe card que daria 404.
import { beforeEach, describe, expect, it, vi } from "vitest";

const demo = vi.hoisted(() => ({ role: "mentor_dpp" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: demo.role }) }),
}));

import { responderDemoIa } from "@/lib/demo/ia";

beforeEach(() => {
  demo.role = "mentor_dpp";
});

describe("demo — regularização", () => {
  it("mentor DPP: card com a dupla de exemplo e os passos selecionáveis do wizard demo", async () => {
    const r = await responderDemoIa("posso regularizar meus encontros?");
    const b = r?.ui.find((x) => x.kind === "regularizacao");
    expect(b).toEqual({
      kind: "regularizacao",
      duplas: [{ dupla_id: "dupla-exemplo-1", mentorado: "Matheus", turma: "T1", passos: [2, 3, 4] }],
      total_duplas: 1,
      total_passos: 3,
    });
    expect(r?.content).not.toMatch(/anistia/i);
    expect(r?.content).not.toMatch(/[—–]/);
  });

  it("outras personas não recebem o card", async () => {
    for (const role of ["coordenacao", "supervisor", "mentorado", "mentor_especialista"]) {
      demo.role = role;
      const r = await responderDemoIa("posso regularizar meus encontros?");
      expect(r?.ui.some((x) => x.kind === "regularizacao") ?? false, role).toBe(false);
    }
  });
});
