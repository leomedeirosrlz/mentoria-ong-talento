import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cargaComPersona } from "./retrospectiva-apelido-ia.fixture";
import { montarSequenciaDaEdicao } from "./retrospectiva-edicao-cenas";
import { agruparCenasEmTelas } from "./retrospectiva-agregada-telas";

const m = vi.hoisted(() => ({
  chamarModelo: vi.fn(),
  providerConfigurado: vi.fn(),
}));
vi.mock("./ia/provider", () => ({
  chamarModelo: m.chamarModelo,
  providerConfigurado: m.providerConfigurado,
}));

import {
  apelidoValido,
  envelopeDoApelido,
  gerarRawApelidosDaCarga,
  montarPromptApelido,
} from "./retrospectiva-apelido-ia";

const resposta = (content: string) => ({
  ok: true as const,
  mensagem: { role: "assistant" as const, content },
});

beforeEach(() => {
  vi.resetAllMocks();
  m.providerConfigurado.mockReturnValue(true);
});
afterEach(() => vi.unstubAllEnvs());

describe("apelidoValido", () => {
  it("aceita de 1 a 3 palavras curtas em pt-BR", () => {
    expect(apelidoValido("Mão na massa")).toBe("Mão na massa");
    expect(apelidoValido(" Abre-caminhos. ")).toBe("Abre-caminhos");
  });
  it.each([
    ["vazio", ""],
    ["longo", "Exploradora incansável de rumos"],
    ["quatro palavras", "Uma dupla que voa"],
    ["travessão", "Faz — ponte"],
    ["dígito", "Dupla 10"],
    ["aspas", "\"Faz-ponte\""],
    ["nome próprio no meio", "Dupla Maria"],
    ["caixa alta", "FAZ-PONTE"],
    ["emoji", "Faz-ponte 🌉"],
    ["inglês", "The bridge"],
  ])("recusa %s", (_, texto) => {
    expect(apelidoValido(texto)).toBeNull();
  });
});

describe("montarPromptApelido", () => {
  it("leva só ids e contagens, sem nome, data nem tema livre", async () => {
    vi.stubEnv("RETROSPECTIVA_APELIDO_IA", "1");
    m.chamarModelo.mockResolvedValue(resposta("Caça-porquês"));
    await gerarRawApelidosDaCarga(cargaComPersona());
    // O provedor da preview exige x-opencode-session: vai um id estável da persona.
    expect(m.chamarModelo.mock.calls[0][1]).toBe("retro-apelido:estudos");
    const mensagens = m.chamarModelo.mock.calls[0][0] as { content: string }[];
    const prompt = mensagens.map((x) => x.content).join("\n");
    expect(prompt).toContain("estudos");
    expect(prompt).toContain("carreira");
    for (const proibido of [
      "Ana",
      "Silva",
      "Marta",
      "Maria",
      "bairro",
      "2026",
      "03-0",
      "Caça-porquês",
      "Estudos",
      "Carreira",
      "conversaram",
    ]) {
      expect(prompt).not.toContain(proibido);
    }
    const opcoes = m.chamarModelo.mock.calls[0][2];
    expect(opcoes).toMatchObject({ esforco: "baixo" });
    expect(opcoes.timeoutMs).toBeLessThanOrEqual(2500);
    expect(opcoes.maxTokens).toBeLessThanOrEqual(48);
  });

  it("serializa a persona e as contagens", () => {
    const [, usuario] = montarPromptApelido({
      personaId: "estudos",
      assuntos: [{ id: "estudos", encontros: 2 }],
    });
    expect(JSON.parse(usuario.content!)).toEqual({
      persona_de_regra: "estudos",
      assuntos: [{ id: "estudos", encontros: 2 }],
    });
  });
});

describe("gerarRawApelidosDaCarga", () => {
  it("flag desligada: nenhuma chamada", async () => {
    await expect(gerarRawApelidosDaCarga(cargaComPersona())).resolves.toBeNull();
    expect(m.chamarModelo).not.toHaveBeenCalled();
  });

  it("flag ligada sem provider configurado: nenhuma chamada", async () => {
    vi.stubEnv("RETROSPECTIVA_APELIDO_IA", "1");
    m.providerConfigurado.mockReturnValue(false);
    await expect(gerarRawApelidosDaCarga(cargaComPersona())).resolves.toBeNull();
    expect(m.chamarModelo).not.toHaveBeenCalled();
  });

  it("flag ligada com resposta válida: a copy nasce e a tela troca o nome", async () => {
    vi.stubEnv("RETROSPECTIVA_APELIDO_IA", "1");
    m.chamarModelo.mockResolvedValue(resposta("Caça-porquês de estudar"));
    const carga = cargaComPersona();
    const raw = await gerarRawApelidosDaCarga(carga);
    expect(raw).toEqual([envelopeDoApelido("estudos", "Caça-porquês de estudar")]);

    const { cenas, copyPorCapitulo } = montarSequenciaDaEdicao(carga, {
      rawPorCapitulo: raw!,
    });
    expect(copyPorCapitulo[0].cenas.map((c) => c.cena_id)).toEqual(["perfil"]);
    expect(cenas).toContainEqual(
      expect.objectContaining({
        tipo: "copy",
        cenaId: "perfil",
        texto: "Caça-porquês de estudar",
        fatoOrigem: "persona:estudos",
      }),
    );
    const persona = agruparCenasEmTelas(cenas).find(
      (t) => t.tipo === "persona",
    );
    expect(persona).toMatchObject({
      persona: { nome: "Caça-porquês de estudar", origem: "modelo" },
    });
  });

  it("apelido com palavras novas passa: a âncora é o formato, não o vocabulário", async () => {
    vi.stubEnv("RETROSPECTIVA_APELIDO_IA", "1");
    m.chamarModelo.mockResolvedValue(resposta("Desbravadores de rumos"));
    const carga = cargaComPersona();
    const raw = await gerarRawApelidosDaCarga(carga);
    // Só a cena do apelido é processada: as outras não viram omissões.
    const { cenas, copyPorCapitulo } = montarSequenciaDaEdicao(carga, {
      rawPorCapitulo: raw!,
      cenaIds: ["perfil"],
    });
    expect(copyPorCapitulo[0].omissoes).toEqual([]);
    const persona = agruparCenasEmTelas(cenas).find((t) => t.tipo === "persona");
    expect(persona).toMatchObject({
      persona: { nome: "Desbravadores de rumos", origem: "modelo" },
    });
  });

  it("frase no lugar do apelido segue ancorada: cai na regra sem omissão", () => {
    const carga = cargaComPersona();
    const { cenas, copyPorCapitulo } = montarSequenciaDaEdicao(carga, {
      rawPorCapitulo: [envelopeDoApelido("estudos", "Uma dupla que sonhava muito alto.")],
      cenaIds: ["perfil"],
    });
    // A frase do fallback é ancorada no fato e passa; só o modelo foi recusado.
    expect(copyPorCapitulo[0].cenas).toEqual([]);
    expect(copyPorCapitulo[0].omissoes).toEqual([]);
    const persona = agruparCenasEmTelas(cenas).find((t) => t.tipo === "persona");
    expect(persona).toMatchObject({ persona: { origem: "regra" } });
  });

  it.each([
    ["resposta inválida", () => resposta("Dupla de 10 anos")],
    ["erro do provider", () => ({ ok: false as const, erro: "indisponível" })],
    ["truncada", () => ({ ...resposta("Caça"), truncado: true })],
  ])("%s: fica o apelido de regra", async (_, fazer) => {
    vi.stubEnv("RETROSPECTIVA_APELIDO_IA", "1");
    m.chamarModelo.mockResolvedValue(fazer());
    await expect(gerarRawApelidosDaCarga(cargaComPersona())).resolves.toBeNull();
  });

  it("exceção do provider: fica o apelido de regra", async () => {
    vi.stubEnv("RETROSPECTIVA_APELIDO_IA", "1");
    m.chamarModelo.mockRejectedValue(new Error("boom"));
    await expect(gerarRawApelidosDaCarga(cargaComPersona())).resolves.toBeNull();
  });

  it("timeout: não espera o provider travado", async () => {
    vi.useFakeTimers();
    try {
      vi.stubEnv("RETROSPECTIVA_APELIDO_IA", "1");
      m.chamarModelo.mockReturnValue(new Promise(() => {}));
      const pronto = gerarRawApelidosDaCarga(cargaComPersona());
      await vi.advanceTimersByTimeAsync(3000);
      await expect(pronto).resolves.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
