// Fluxo do apelido por modelo: lote (rascunho persistido e checklist) e
// reaplicação na leitura viva, que só aceita a versão publicada.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cargaComPersona } from "./retrospectiva-apelido-ia.fixture";
import { agruparCenasEmTelas } from "./retrospectiva-agregada-telas";
import { montarSequenciaDaEdicao } from "./retrospectiva-edicao-cenas";
import { envelopeDoApelido } from "./retrospectiva-apelido-ia";

const m = vi.hoisted(() => ({
  chamarModelo: vi.fn(),
  providerConfigurado: vi.fn(),
  carregarRetroJovem: vi.fn(),
  carregarRetroMentor: vi.fn(),
  lerPublicadaDoLeitor: vi.fn(),
}));
vi.mock("./ia/provider", () => ({
  chamarModelo: m.chamarModelo,
  providerConfigurado: m.providerConfigurado,
}));
vi.mock("./retrospectiva-carga", () => ({
  carregarRetroJovem: m.carregarRetroJovem,
  carregarRetroMentor: m.carregarRetroMentor,
}));
vi.mock("./retrospectiva-geracoes", () => ({
  lerPublicadaDoLeitor: m.lerPublicadaDoLeitor,
}));

import { executarLoteRetrospectiva } from "./retrospectiva-lote";
import { tentarSequenciaEdicaoAgregadaJovem } from "./retrospectiva-edicao-agregada";
import type { RegistrarGeracao } from "./retrospectiva-geracoes-core";

// Apelido ancorado nas palavras da frase de regra, que a engine aceita.
const APELIDO = "Caça-porquês de estudar";
const resposta = (content: string) => ({
  ok: true as const,
  mensagem: { role: "assistant" as const, content },
});

beforeEach(() => {
  vi.resetAllMocks();
  m.providerConfigurado.mockReturnValue(true);
});
afterEach(() => vi.unstubAllEnvs());

function par() {
  return { pessoaId: "p1", papel: "jovem" as const, carga: cargaComPersona() };
}

describe("lote com apelido por modelo", () => {
  it("flag desligada: nenhuma chamada e nenhuma copy de perfil", async () => {
    const r = await executarLoteRetrospectiva([par()]);
    expect(m.chamarModelo).not.toHaveBeenCalled();
    const ok = r.dryRun[0];
    if (!ok.ok) throw new Error(ok.erro);
    expect(ok.rascunho.sequencia.some((c) => c.tipo === "copy")).toBe(false);
  });

  it("flag ligada: a copy vai para copyPorCapitulo e para a sequência persistida", async () => {
    vi.stubEnv("RETROSPECTIVA_APELIDO_IA", "1");
    m.chamarModelo.mockResolvedValue(resposta(APELIDO));
    const registrar = vi.fn<RegistrarGeracao>(async () => ({ id: "v1" }));
    const r = await executarLoteRetrospectiva([par()], {
      persistir: true,
      registrar,
    });
    expect(m.chamarModelo).toHaveBeenCalledTimes(1);
    expect(r.persistencia?.[0]).toMatchObject({ ok: true });

    const montagem = registrar.mock.calls[0][0].montagem as unknown as {
      sequencia: { tipo: string; cenaId?: string; texto?: string }[];
      copyPorCapitulo: { cenas: { cena_id: string; texto: string }[] }[];
    };
    expect(montagem.copyPorCapitulo[0].cenas).toEqual([
      expect.objectContaining({ cena_id: "perfil", texto: APELIDO }),
    ]);
    expect(montagem.sequencia).toContainEqual(
      expect.objectContaining({ tipo: "copy", cenaId: "perfil", texto: APELIDO }),
    );
  });

  it("o checklist continua saudável com o apelido do modelo", async () => {
    vi.stubEnv("RETROSPECTIVA_APELIDO_IA", "1");
    m.chamarModelo.mockResolvedValue(resposta(APELIDO));
    const ligado = (await executarLoteRetrospectiva([par()])).dryRun[0];
    vi.stubEnv("RETROSPECTIVA_APELIDO_IA", "");
    const regra = (await executarLoteRetrospectiva([par()])).dryRun[0];
    if (!ligado.ok || !regra.ok) throw new Error("rascunho");
    const ids = ["sem_fallback_neutro", "privacidade_papel", "sem_slots_pendentes"];
    for (const id of ids) {
      const com = ligado.rascunho.checklist.find((c) => c.id === id);
      const sem = regra.rascunho.checklist.find((c) => c.id === id);
      expect(com?.ok).toBe(sem?.ok);
    }
    expect(ligado.rascunho.checklist.filter((c) => ids.includes(c.id)).every((c) => c.ok)).toBe(true);
  });

  it("resposta inválida: o rascunho sai com o apelido de regra", async () => {
    vi.stubEnv("RETROSPECTIVA_APELIDO_IA", "1");
    m.chamarModelo.mockResolvedValue(resposta("Dupla de 10 anos"));
    const r = (await executarLoteRetrospectiva([par()])).dryRun[0];
    if (!r.ok) throw new Error(r.erro);
    expect(r.rascunho.sequencia.some((c) => c.tipo === "copy")).toBe(false);
    const persona = agruparCenasEmTelas(r.rascunho.sequencia).find((t) => t.tipo === "persona");
    expect(persona).toMatchObject({ persona: { nome: "Caça-porquês", origem: "regra" } });
  });
});

describe("leitura viva reaplica só o apelido publicado", () => {
  function publicadaCom(carga = cargaComPersona(), personaId = "estudos") {
    const base = montarSequenciaDaEdicao(carga, {
      rawPorCapitulo: [envelopeDoApelido(personaId, APELIDO)],
    });
    return {
      montagem_cenas: { sequencia: base.cenas, copyPorCapitulo: base.copyPorCapitulo },
      versao: 1,
    };
  }
  const apelidoDaTela = (cenas: NonNullable<Awaited<ReturnType<typeof tentarSequenciaEdicaoAgregadaJovem>>>) =>
    agruparCenasEmTelas(cenas).find((t) => t.tipo === "persona");

  it("mesmo id, mesma dupla e mesmo capítulo: o apelido volta", async () => {
    m.lerPublicadaDoLeitor.mockResolvedValue(publicadaCom());
    m.carregarRetroJovem.mockResolvedValue(cargaComPersona());
    const cenas = await tentarSequenciaEdicaoAgregadaJovem();
    expect(m.chamarModelo).not.toHaveBeenCalled();
    expect(apelidoDaTela(cenas!)).toMatchObject({
      persona: { nome: APELIDO, origem: "modelo" },
    });
  });

  it("sem copy de perfil na publicada: fica a regra", async () => {
    const base = montarSequenciaDaEdicao(cargaComPersona());
    m.lerPublicadaDoLeitor.mockResolvedValue({
      montagem_cenas: { sequencia: base.cenas, copyPorCapitulo: base.copyPorCapitulo },
      versao: 1,
    });
    m.carregarRetroJovem.mockResolvedValue(cargaComPersona());
    const cenas = await tentarSequenciaEdicaoAgregadaJovem();
    expect(apelidoDaTela(cenas!)).toMatchObject({ persona: { origem: "regra" } });
  });

  it("persona de outro id na publicada: fica a regra", async () => {
    const pub = publicadaCom();
    const seq = pub.montagem_cenas.sequencia.map((c) =>
      c.tipo === "copy" ? { ...c, fatoOrigem: "persona:carreira" } : c,
    );
    m.lerPublicadaDoLeitor.mockResolvedValue({
      montagem_cenas: { ...pub.montagem_cenas, sequencia: seq },
      versao: 1,
    });
    m.carregarRetroJovem.mockResolvedValue(cargaComPersona());
    const cenas = await tentarSequenciaEdicaoAgregadaJovem();
    expect(apelidoDaTela(cenas!)).toMatchObject({ persona: { origem: "regra" } });
  });

  it("dupla diferente no mesmo índice: fica a regra", async () => {
    m.lerPublicadaDoLeitor.mockResolvedValue(publicadaCom(cargaComPersona("d-antiga")));
    m.carregarRetroJovem.mockResolvedValue(cargaComPersona("d-nova"));
    const cenas = await tentarSequenciaEdicaoAgregadaJovem();
    expect(apelidoDaTela(cenas!)).toMatchObject({ persona: { origem: "regra" } });
  });

  it("apelido publicado inválido: fica a regra", async () => {
    const pub = publicadaCom();
    const seq = pub.montagem_cenas.sequencia.map((c) =>
      c.tipo === "copy" ? { ...c, texto: "Dupla 10" } : c,
    );
    m.lerPublicadaDoLeitor.mockResolvedValue({
      montagem_cenas: { ...pub.montagem_cenas, sequencia: seq },
      versao: 1,
    });
    m.carregarRetroJovem.mockResolvedValue(cargaComPersona());
    const cenas = await tentarSequenciaEdicaoAgregadaJovem();
    expect(apelidoDaTela(cenas!)).toMatchObject({ persona: { origem: "regra" } });
  });

  it("sem versão publicada nada é servido, nem o apelido", async () => {
    m.lerPublicadaDoLeitor.mockResolvedValue(null);
    await expect(tentarSequenciaEdicaoAgregadaJovem()).resolves.toBeNull();
  });
});
