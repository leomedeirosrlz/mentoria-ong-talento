import { describe, expect, it } from "vitest";
import {
  devidosDaDupla,
  encontrosOperacionaisComRegularizacao,
} from "@/lib/ciclo";
import { getDemoData } from "@/lib/demo/data";
import { demoDuplas, demoTendenciaSaude } from "@/lib/demo/queries";
import { DEMO_MSG } from "@/lib/demo/shared";

// Espelho demo da campanha 031: as fixtures carregam os dois estados do
// overlay sem mudar as personas rígidas dos e2e. Os casos comportamentais
// abaixo usam clones — a fixture imutável continua contando a mesma história.

const data = getDemoData();
const duplaOk = data.duplas.find((d) => d.id.endsWith("1537"));
const duplaT2c = data.duplas.find((d) => d.id.endsWith("1549"));

describe("fixtures demo do overlay de regularização (T014)", () => {
  it("carrega uma regularização viva e uma anulada nas duplas demo", () => {
    expect(duplaOk?.regularizacao).toEqual({
      numeros: [1, 2],
      anulada_em: null,
    });
    expect(duplaT2c?.regularizacao?.numeros).toEqual([3]);
    expect(duplaT2c?.regularizacao?.anulada_em).toBeTruthy();
  });

  it("demoDuplas preserva o recorte de regularização na leitura do mentor", () => {
    const lidas = demoDuplas("mentor_dpp");
    expect(lidas.find((d) => d.id === duplaOk?.id)?.regularizacao).toEqual(
      duplaOk?.regularizacao
    );
    expect(lidas.find((d) => d.id === duplaT2c?.id)?.regularizacao).toEqual(
      duplaT2c?.regularizacao
    );
  });

  it("o overlay marca rows existentes sem transformar regularizado em realizado", () => {
    const encontros = encontrosOperacionaisComRegularizacao(
      duplaOk!,
      [1, 2, 3, 4, 5, 6]
    );
    expect(encontros).toHaveLength(duplaOk!.encontros.length);
    for (const numero of [1, 2]) {
      const encontro = encontros.find((e) => e.numero === numero);
      expect(encontro?.regularizado).toBe(true);
      expect(encontro?.status).toBe("realizado");
      expect(encontro?.registro).toBeTruthy();
    }
    expect(encontros.some((e) => e.numero === 7)).toBe(false);
  });

  it("regularização anulada não marca a row nem cobre o passo", () => {
    const encontros = encontrosOperacionaisComRegularizacao(
      duplaT2c!,
      [1, 2, 3, 4]
    );
    expect(encontros.find((e) => e.numero === 3)?.regularizado).toBeUndefined();
  });

  it("fato realizado sem registro continua pendência mesmo com overlay vivo", () => {
    const factualSemRegistro = {
      ...duplaOk!,
      encontros: duplaOk!.encontros.map((e) =>
        e.numero === 1 ? { ...e, registro: null } : e
      ),
    };
    const devidos = devidosDaDupla(
      factualSemRegistro,
      data.cicloEventos,
      new Date()
    );
    expect(devidos).toContainEqual(
      expect.objectContaining({ numero: 1, tipo: "pendencia_registro" })
    );
  });

  it("passo vivo regularizado sai do devido sem virar realizado; anulado volta a cobrar", () => {
    const semPasso4 = {
      ...duplaOk!,
      encontros: duplaOk!.encontros.filter((e) => e.numero !== 4),
      regularizacao: { numeros: [4], anulada_em: null },
    };
    const vivo = devidosDaDupla(semPasso4, data.cicloEventos, new Date());
    expect(vivo.some((d) => d.numero === 4)).toBe(false);
    expect(
      semPasso4.encontros.some((e) => e.numero === 4 && e.status === "realizado")
    ).toBe(false);

    const anulado = {
      ...semPasso4,
      regularizacao: {
        numeros: [4],
        anulada_em: new Date().toISOString(),
      },
    };
    const cobrado = devidosDaDupla(anulado, data.cicloEventos, new Date());
    expect(cobrado).toContainEqual(
      expect.objectContaining({ numero: 4, tipo: "atraso" })
    );
    expect(
      anulado.encontros.some((e) => e.numero === 4 && e.status === "realizado")
    ).toBe(false);
  });

  it("a tendência demo continua contando duplas, sem criar nem apagar histórico", () => {
    const dias = demoTendenciaSaude(data, {}, 7, new Date());
    const vivas = data.duplas.filter(
      (d) => d.status === "ativa" || d.status === "pausada"
    ).length;
    expect(dias).toHaveLength(7);
    for (const dia of dias) {
      expect(dia.risco + dia.atencao + dia.ok).toBe(vivas);
    }
  });

  it("mutações demo seguem bloqueadas pela mesma mensagem", () => {
    expect(DEMO_MSG).toBe("Modo demonstração. Nada é gravado de verdade.");
  });
});
