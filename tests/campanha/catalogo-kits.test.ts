import { describe, expect, it } from "vitest";
import {
  COPY_PONTOS,
  acoesDaTrilha,
  derivarCreditosAdulto,
  derivarCreditosJovem,
  estadoKitCompletoAdulto,
  estadoKitJovem,
  estadoKitPadraoAdulto,
  tetoDaTrilha,
  textoEstadoConsolidacao,
  textoProgressoPontos,
  totalPontos,
  unirDerivadoLedger,
} from "@/lib/campanha";
import { JANELA, habito } from "./helpers";

const baseCompleta = {
  acessoOnboarding: true,
  termoAssinado: true,
  perfilCompleto: true,
};

describe("catálogo e tetos calculados", () => {
  it("calcula os tetos por trilha sem digitá-los no catálogo", () => {
    expect(tetoDaTrilha("mentor_com_dupla")).toBe(170);
    expect(tetoDaTrilha("mentor_sem_dupla")).toBe(85);
    expect(tetoDaTrilha("especialista")).toBe(90);
    expect(tetoDaTrilha("hibrido_com_dupla")).toBe(190);
    expect(tetoDaTrilha("jovem", { temEncontroAvaliavel: true })).toBe(70);
    expect(tetoDaTrilha("jovem", { temEncontroAvaliavel: false })).toBe(60);
  });

  it("sem encontro avaliável, a participação sai do denominador do jovem", () => {
    const acoes = acoesDaTrilha("jovem", { temEncontroAvaliavel: false });
    expect(acoes.map((acao) => acao.chave)).not.toContain("jovem:avaliacao_encontro");
    expect(acoesDaTrilha("jovem", { temEncontroAvaliavel: true }).map((acao) => acao.chave))
      .toContain("jovem:avaliacao_encontro");
  });

  it("mostra progresso como X de Y e explica que pontos não destravam kit", () => {
    expect(textoProgressoPontos(95, 170)).toBe("Seus pontos: 95 de 170");
    expect(COPY_PONTOS.comoCalculamos).toBe(
      "Os pontos medem seu esforço. Os brindes dependem dos requisitos."
    );
    expect(COPY_PONTOS.semBeneficioMaterial).toContain("não destravam kit");
  });
});

describe("kits binários", () => {
  it("pontos altos sem termo não destravam kit e o texto diz o requisito que falta", () => {
    const base = { acessoOnboarding: true, termoAssinado: false, perfilCompleto: true };
    const dias = ["2026-12-01", "2026-12-02", "2026-12-08", "2026-12-09"];
    const eventos = dias.map((dia, n) => habito(`e${n + 1}`, "d1", dia));
    const derivados = derivarCreditosAdulto({
      trilha: "mentor_com_dupla",
      base,
      estoque: { s0: 0, resolvidosAtual: 0, maiorResolvidos: 0 },
      eventosHabito: eventos,
      papel: { feedbackEnviado: true },
      janela: JANELA,
    });
    expect(totalPontos(derivados)).toBe(140);
    const padrao = estadoKitPadraoAdulto(base);
    const completo = estadoKitCompletoAdulto({
      trilha: "mentor_com_dupla",
      base,
      estoque: { s0: 0, resolvidosAtual: 0, maiorResolvidos: 0 },
      temDividaAtual: false,
    });
    expect(padrao.completo).toBe(false);
    expect(completo.completo).toBe(false);
    expect(completo.textoAcessivel).toBe("Falta 1 requisito: assinar o termo");
  });

  it("mentor sem dupla só completa por exceção auditada", () => {
    const semExcecao = estadoKitCompletoAdulto({
      trilha: "mentor_sem_dupla",
      base: baseCompleta,
    });
    expect(semExcecao.completo).toBe(false);
    expect(semExcecao.proximoPasso).toBe("receber exceção auditada da coordenação");
    const comExcecao = estadoKitCompletoAdulto({
      trilha: "mentor_sem_dupla",
      base: baseCompleta,
      excecaoConcedida: true,
    });
    expect(comExcecao.completo).toBe(true);
    expect(comExcecao.via).toBe("excecao");
  });

  it("especialista exige base e grade; híbrido usa o estoque da dupla como portão", () => {
    expect(
      estadoKitCompletoAdulto({
        trilha: "especialista",
        base: baseCompleta,
        gradeEspecialistaPreenchida: true,
      }).completo
    ).toBe(true);
    expect(
      estadoKitCompletoAdulto({
        trilha: "hibrido_com_dupla",
        base: baseCompleta,
        estoque: { s0: 2, resolvidosAtual: 2, maiorResolvidos: 2 },
        temDividaAtual: false,
        gradeEspecialistaPreenchida: false,
      }).completo
    ).toBe(true);
  });
});

describe("união derivado ∪ ledger", () => {
  it("marca derivado ainda não gravado como a consolidar e não duplica chave", () => {
    const derivados = [
      { chave: "base:termo", pontos: 30, origem: "derivado" as const },
      { chave: "base:perfil", pontos: 15, origem: "derivado" as const },
    ];
    const ledger = [{ chave: "base:termo", pontos: 30, origem: "derivado" as const }];
    const uniao = unirDerivadoLedger(derivados, ledger);
    expect(uniao.total).toBe(45);
    expect(uniao.totalAConsolidar).toBe(15);
    expect(uniao.creditos.find((c) => c.chave === "base:termo")?.fonte).toBe("ledger");
    expect(textoEstadoConsolidacao("a_consolidar")).toBe("a consolidar");
  });
});

describe("trilha do jovem", () => {
  const fatos = {
    onboardingConcluido: true,
    disponibilidadePreenchida: true,
    termoProprioAssinado: true,
    existeEncontroAvaliavel: true,
    avaliacaoEnviada: true,
    feedbackEnviado: true,
  };

  it("avaliação pontua envio quando existe encontro avaliável", () => {
    expect(totalPontos(derivarCreditosJovem(fatos))).toBe(70);
    expect(totalPontos(derivarCreditosJovem({ ...fatos, avaliacaoEnviada: false }))).toBe(60);
    expect(
      totalPontos(
        derivarCreditosJovem({ ...fatos, existeEncontroAvaliavel: false, avaliacaoEnviada: true })
      )
    ).toBe(60);
  });

  it("autorização pendente bloqueia só o kit, sem alterar pontos nem participação", () => {
    const sem = derivarCreditosJovem({ ...fatos, autorizacaoResponsavelPendente: true });
    const com = derivarCreditosJovem({ ...fatos, autorizacaoResponsavelPendente: false });
    expect(sem).toEqual(com);
    const kitSem = estadoKitJovem({ ...fatos, autorizacaoResponsavelPendente: true });
    const kitCom = estadoKitJovem({ ...fatos, autorizacaoResponsavelPendente: false });
    expect(kitSem.completo).toBe(false);
    expect(kitSem.requisitos.find((r) => r.chave === "jovem:autorizacao_responsavel")).toMatchObject({
      cumprido: false,
      titulo: "quitar a autorização do responsável",
    });
    expect(kitCom.completo).toBe(true);
    expect(kitCom.requisitos.map((r) => r.chave)).not.toContain("jovem:autorizacao_responsavel");
  });

  it("jovem sem pendência aplicável — maior ou autorização quitada — recebe o kit", () => {
    expect(estadoKitJovem({ ...fatos, autorizacaoResponsavelPendente: false }).completo).toBe(true);
    expect(estadoKitJovem(fatos).completo).toBe(true);
  });
});

describe("correções da revisão independente", () => {
  it("exceção auditada não dispensa base obrigatória", () => {
    const kit = estadoKitCompletoAdulto({
      trilha: "mentor_sem_dupla",
      base: { acessoOnboarding: true, termoAssinado: false, perfilCompleto: true },
      excecaoConcedida: true,
    });
    expect(kit.completo).toBe(false);
    expect(kit.textoAcessivel).toBe("Falta 1 requisito: assinar o termo");
  });

  it("exceção de justiça cumpre o requisito operacional, mas nunca a base", () => {
    const entrada = {
      trilha: "mentor_com_dupla" as const,
      estoque: { s0: 2, resolvidosAtual: 0, maiorResolvidos: 0 },
      temDividaAtual: false,
      excecaoConcedida: true,
    };
    const operacionalCoberto = estadoKitCompletoAdulto({ ...entrada, base: baseCompleta });
    expect(operacionalCoberto.completo).toBe(true);
    expect(operacionalCoberto.via).toBe("excecao");

    const semTermo = estadoKitCompletoAdulto({
      ...entrada,
      base: { acessoOnboarding: true, termoAssinado: false, perfilCompleto: true },
    });
    expect(semTermo.completo).toBe(false);
    expect(semTermo.textoAcessivel).toBe("Falta 1 requisito: assinar o termo");

    const comDividaAtual = estadoKitCompletoAdulto({
      ...entrada,
      base: baseCompleta,
      temDividaAtual: true,
    });
    expect(comDividaAtual.completo).toBe(false);
    expect(
      comDividaAtual.requisitos.find((r) => r.chave === "divida:sem_divida_atual")?.cumprido
    ).toBe(false);
  });

  it("S0=0 com dívida pós-D0 não completa kit", () => {
    const kit = estadoKitCompletoAdulto({
      trilha: "mentor_com_dupla",
      base: baseCompleta,
      estoque: { s0: 0, resolvidosAtual: 0, maiorResolvidos: 0 },
      temDividaAtual: true,
    });
    expect(kit.completo).toBe(false);
    expect(kit.requisitos.find((r) => r.chave === "divida:sem_divida_atual")?.cumprido).toBe(false);
  });

  it("S0 totalmente resolvido com dívida nova não completa kit", () => {
    const kit = estadoKitCompletoAdulto({
      trilha: "mentor_com_dupla",
      base: baseCompleta,
      estoque: { s0: 3, resolvidosAtual: 3, maiorResolvidos: 3 },
      temDividaAtual: true,
    });
    expect(kit.completo).toBe(false);
  });

  it("sem dívida nova e estoque zerado o kit completa pela regra", () => {
    const kit = estadoKitCompletoAdulto({
      trilha: "mentor_com_dupla",
      base: baseCompleta,
      estoque: { s0: 3, resolvidosAtual: 3, maiorResolvidos: 3 },
      temDividaAtual: false,
    });
    expect(kit.completo).toBe(true);
    expect(kit.via).toBe("regra");
  });
});
