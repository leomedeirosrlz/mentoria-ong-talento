import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// cookie jar em memória — o suficiente para a baseline demo (cookies/headers
// de next/headers não existem fora do request)
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (nome: string) =>
      jar.has(nome) ? { value: jar.get(nome)! } : undefined,
    set: (nome: string, valor: string) => {
      jar.set(nome, valor);
    },
    delete: (nome: string) => {
      jar.delete(nome);
    },
  }),
  headers: async () => new Headers(),
}));

import { registrarDemoBaselineAvisos } from "@/lib/demo/mode";
import { contarChegadasDepois } from "@/lib/notificacoes-core";

// 14:50 em São Paulo; o dataset tem itens de "hoje às 16:20/17:00"
const AGORA = "2026-12-18T17:50:00.000Z";
const HOJE_1620 = "2026-12-18T19:20:00.000Z";
const HOJE_1700 = "2026-12-18T20:00:00.000Z";

describe("baseline demo do sino com itens ancorados mais tarde hoje", () => {
  beforeEach(() => {
    jar.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(AGORA));
  });
  afterEach(() => vi.useRealTimers());

  it("abrir o painel zera o badge mesmo antes do horário do item", async () => {
    const base = await registrarDemoBaselineAvisos(
      "mentorado",
      HOJE_1700,
      HOJE_1700
    );
    expect(base).toBe(HOJE_1700);
    expect(contarChegadasDepois([HOJE_1700, HOJE_1620], base)).toBe(0);
  });

  it("sem teto do dataset mantém o clamp no relógio", async () => {
    const base = await registrarDemoBaselineAvisos("mentorado", HOJE_1700);
    expect(base).toBe(AGORA);
  });

  it("o teto limita ao dataset: vistoAteEm além dele não avança a baseline", async () => {
    const base = await registrarDemoBaselineAvisos(
      "mentorado",
      "2027-01-01T00:00:00.000Z",
      HOJE_1700
    );
    expect(base).toBe(HOJE_1700);
  });
});
