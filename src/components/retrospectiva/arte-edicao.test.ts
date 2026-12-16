import { describe, expect, it } from "vitest";
import { GRADE_ATLAS, MATRIZES, ORDEM_MATRIZES } from "@/lib/retrospectiva-shader/matrizes";
import {
  paletaDaEtapaAgregada,
  TINTAS,
  vidroDaEtapa,
  vidroDoCapitulo,
  type EtapaRetroId,
} from "./arte-edicao";

describe("arte dos stories", () => {
  it("cada capítulo escolhe uma silhueta própria no shader e no pôster", () => {
    const etapas = Object.keys(TINTAS) as EtapaRetroId[];
    const desenhos = etapas.map((etapa) => {
      const cena = vidroDaEtapa(etapa, "Bia", false);
      expect(ORDEM_MATRIZES[cena.cenaIndex]).toBe(cena.id);
      return MATRIZES[cena.id].banho;
    });
    expect(new Set(desenhos).size).toBe(etapas.length);
    expect(ORDEM_MATRIZES.length).toBeLessThanOrEqual(GRADE_ATLAS[0] * GRADE_ATLAS[1]);
    expect(ORDEM_MATRIZES).toContain("horizonte");
    expect(ORDEM_MATRIZES).toContain("constelacao");
    expect(ORDEM_MATRIZES).toContain("travessia");
  });

  it("vidroDoCapitulo diferencia especialista e mentor sem sair da paleta mineral", () => {
    const dpp = vidroDoCapitulo({
      etapa: "encontros_horas",
      seed: "bia",
      trilha: "dpp",
      papel: "jovem",
      indiceCapitulo: 0,
    });
    const esp = vidroDoCapitulo({
      etapa: "encontros_horas",
      seed: "bia",
      trilha: "especialista",
      papel: "jovem",
      indiceCapitulo: 2,
    });
    const mentor = vidroDoCapitulo({
      etapa: "encontros_horas",
      seed: "carlos",
      trilha: "dpp",
      papel: "mentor",
      indiceCapitulo: 1,
    });
    const virada = vidroDoCapitulo({
      etapa: "virada_capitulo",
      seed: "bia",
      trilha: "dpp",
      papel: "jovem",
      indiceCapitulo: 1,
    });

    expect(virada.id).toBe("travessia");
    expect(esp.corProfundidade).not.toEqual(dpp.corProfundidade);
    expect(mentor.corProfundidade).not.toEqual(dpp.corProfundidade);
    expect(esp.rotacao).not.toBe(dpp.rotacao);

    const palEsp = paletaDaEtapaAgregada({ etapa: "encontros_horas", trilha: "especialista" });
    expect(palEsp.papel).toBe("#12272b");
    const palComp = paletaDaEtapaAgregada({ etapa: "competencias", papelLeitor: "mentor" });
    expect(palComp.material).toBe("arcos");
  });
});
