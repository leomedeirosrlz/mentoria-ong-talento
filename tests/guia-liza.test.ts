import { describe, expect, it } from "vitest";
import {
  chaveVisto,
  gravarMemoriaGuia,
  GUIA_IDS,
  guiaParaAbrir,
  GUIAS,
  hrefComGuia,
  lerGuiaDaUrl,
  lerMemoriaGuia,
  MEMORIA_VAZIA,
  paradasPresentes,
  type FatosGuia,
  type GuiaId,
  type MemoriaGuia,
} from "../src/lib/guia-liza";

const novato: FatosGuia = {
  jovem: "Maximiliano",
  encontrosRealizados: 0,
  encontrosMarcados: 0,
  registros: 0,
  pedidos: 0,
  horariosAbertos: 0,
};
const experiente: FatosGuia = {
  encontrosRealizados: 6,
  encontrosMarcados: 7,
  registros: 6,
  pedidos: 1,
  horariosAbertos: 3,
};

const abre = (
  guia: GuiaId,
  fatos: FatosGuia,
  memoria: Partial<MemoriaGuia> = {},
  demo = false,
  parada?: string
) =>
  guiaParaAbrir({
    guia,
    parada,
    fatos,
    memoria: { ...MEMORIA_VAZIA, ...memoria },
    demo,
  });

describe("régua de quando abrir", () => {
  it("abre os seis pra quem nunca fez nada", () => {
    for (const g of GUIA_IDS) expect(abre(g, novato)?.id).toBe(g);
  });

  it("não abre nada pra quem tem histórico", () => {
    for (const g of GUIA_IDS) expect(abre(g, experiente)).toBeNull();
  });

  it("fato desconhecido não abre", () => {
    for (const g of GUIA_IDS) expect(abre(g, {})).toBeNull();
  });

  it("na demo nada abre sozinho", () => {
    for (const g of GUIA_IDS) expect(abre(g, novato, {}, true)).toBeNull();
  });

  it("visto ou ação feita não volta", () => {
    for (const g of GUIA_IDS) {
      expect(abre(g, novato, { vistos: [chaveVisto(g)] })).toBeNull();
      expect(abre(g, novato, { feitos: [g] })).toBeNull();
    }
  });

  it("o fim do wizard abre o inicio mesmo com histórico", () => {
    expect(abre("inicio", experiente, { pendente: true })?.id).toBe("inicio");
  });

  it("na demo, só o primeiro acesso recém-feito abre o inicio", () => {
    expect(abre("inicio", experiente, { pendente: true }, true)?.id).toBe("inicio");
    expect(abre("dupla", novato, { pendente: true }, true)).toBeNull();
  });

  it("dupla abre com até 1 encontro realizado", () => {
    expect(abre("dupla", { encontrosRealizados: 1 })).not.toBeNull();
    expect(abre("dupla", { encontrosRealizados: 2 })).toBeNull();
  });

  it("registrar dispensa um passo de cada vez", () => {
    const m = { vistos: ["registrar:1"] };
    expect(abre("registrar", novato, m, false, "1")).toBeNull();
    expect(abre("registrar", novato, m, false, "2")).not.toBeNull();
  });
});

describe("textos", () => {
  const paradas = GUIA_IDS.flatMap((g) => [
    ...GUIAS[g].paradas,
    ...(GUIAS[g].porta ? [GUIAS[g].porta.parada] : []),
  ]);
  const variantes: FatosGuia[] = [
    {},
    { jovem: "Maria Eduarda", trilha: "dpp" },
    { jovem: "Maria Eduarda", trilha: "especialista" },
  ];
  const falas = [
    ...paradas.flatMap((p) => variantes.map((f) => p.texto(f))),
    ...GUIA_IDS.flatMap((g) => GUIAS[g].porta?.semAlvo ?? []),
  ];

  it("curtos, sem travessão, sem jargão e sem rótulo aposentado", () => {
    for (const t of falas) {
      expect(t.length, t).toBeLessThanOrEqual(140);
      expect(t).not.toMatch(
        /[—–]|cli(que|car)|semáforo|Ver ficha|Marcar data|Registrar como foi/i
      );
      expect(t).not.toMatch(/undefined|null/);
    }
  });

  it("os guias de página têm no máximo 4 paradas na mesma tela", () => {
    // "semana"/"vazio" e "ajuda"/"menu" nunca coexistem
    const juntas = paradasPresentes(
      GUIAS.inicio.paradas,
      (a) => a !== "inicio-vazio" && a !== "nav-menu"
    );
    expect(juntas.length).toBeLessThanOrEqual(4);
    expect(GUIAS.dupla.paradas.length).toBeLessThanOrEqual(4);
  });
});

describe("alvos presentes", () => {
  const na = (...nomes: string[]) => (a: string) => nomes.includes(a);

  it("pula parada sem alvo e escolhe o primeiro alvo presente", () => {
    const r = paradasPresentes(
      GUIAS.inicio.paradas,
      na("inicio-vazio", "nav-menu")
    );
    expect(r.map((p) => p.alvo)).toEqual(["inicio-vazio", "nav-menu"]);
  });

  it("sem alvo nenhum, sobra lista vazia", () => {
    expect(paradasPresentes(GUIAS.dupla.paradas, na())).toEqual([]);
  });
});

describe("memória", () => {
  it("ida e volta", () => {
    const m: MemoriaGuia = {
      v: 1,
      vistos: ["dupla"],
      feitos: ["agendar"],
      pendente: true,
    };
    expect(lerMemoriaGuia(gravarMemoriaGuia(m))).toEqual(m);
  });

  it("lixo, versão antiga e tipos errados viram memória limpa", () => {
    for (const bruto of [null, undefined, "", "x", "null", "[]", '{"v":0}'])
      expect(lerMemoriaGuia(bruto)).toEqual(MEMORIA_VAZIA);
    expect(
      lerMemoriaGuia('{"v":1,"vistos":"dupla","feitos":[1,"x","apoio"],"pendente":"sim"}')
    ).toEqual({ v: 1, vistos: [], feitos: ["apoio"], pendente: false });
  });
});

describe("?guia=", () => {
  it("só aceita guia conhecido", () => {
    expect(lerGuiaDaUrl("?aba=encontros&guia=dupla")).toBe("dupla");
    expect(lerGuiaDaUrl("?guia=outro")).toBeNull();
    expect(lerGuiaDaUrl("")).toBeNull();
  });

  it("preserva query e âncora ao montar o link", () => {
    expect(hrefComGuia("/", "inicio")).toBe("/?guia=inicio");
    expect(hrefComGuia("/duplas/1?aba=pessoas", "dupla")).toBe(
      "/duplas/1?aba=pessoas&guia=dupla"
    );
    expect(hrefComGuia("/perfil#horarios", "horarios")).toBe(
      "/perfil?guia=horarios#horarios"
    );
  });
});
