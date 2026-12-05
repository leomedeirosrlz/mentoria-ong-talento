import { describe, expect, it } from "vitest";
import {
  exigenciasDoCenario,
  friccaoDoCenario,
  simularCenariosPlano,
} from "@/lib/plano-cenarios";
import { CICLO_16, encAgendado, encRealizado, mkDupla } from "./helpers";

// mesma régua do calendário real: 4 feitos, 12 a fazer, encerramento curto
// e o recesso do fixture entre o 12º e o 13º
const ENCERRAMENTO = {
  id: "ev-fim-cen",
  cronograma_id: "cron-t1",
  tipo: "evento_encerramento" as const,
  numero: null,
  data: "2026-01-20",
  data_fim: null,
  status: "pendente" as const,
  observacao: null,
  ordem: 170,
  titulo: "Encerramento",
  fase: null,
  instrumentos: [],
};
const EVENTOS = [...CICLO_16, ENCERRAMENTO];

const dupla4 = () =>
  mkDupla({
    iniciada_em: "2025-10-01",
    encontros: [1, 2, 3, 4].map((n, i) =>
      encRealizado(n, CICLO_16.filter((e) => e.tipo === "encontro")[i].data!)
    ),
  });

describe("simularCenariosPlano", () => {
  it("compara caminhos e devolve o melhor viável com data literal", () => {
    const r = simularCenariosPlano({
      dupla: dupla4(),
      eventos: EVENTOS,
      hoje: new Date("2025-11-25T12:00:00-03:00"),
    });

    // universo pequeno e ordenado: viável primeiro, data mais cedo
    expect(r.cenarios.length).toBeGreaterThanOrEqual(4);
    expect(r.cenarios.filter((c) => c.viavel).every((c) => c.data != null)).toBe(
      true
    );
    const datas = r.cenarios.map((c) => c.data ?? "9999");
    expect([...datas].sort()).toEqual(datas);

    expect(r.melhor).not.toBeNull();
    expect(r.melhor!.viavel).toBe(true);
    expect(r.melhor!.data! <= "2026-01-20").toBe(true);
    // o melhor caminho nomeia o custo: decisão de recesso ou fusão
    expect(
      r.melhor!.decisaoRecesso != null || r.melhor!.fusao.length > 0
    ).toBe(true);
  });

  it("matriz enxuta: corta em 16 e mantém o melhor e o de menor fricção", () => {
    const r = simularCenariosPlano({
      dupla: dupla4(),
      eventos: EVENTOS,
      hoje: new Date("2025-11-25T12:00:00-03:00"),
    });
    expect(r.cenarios.length).toBeLessThanOrEqual(16);
    expect(r.cenarios.some((c) => c.id === r.melhor?.id)).toBe(true);
    expect(r.cenarios.some((c) => c.id === r.menorFriccao?.cenario.id)).toBe(
      true
    );
    const chaves = r.cenarios.map(
      (c) =>
        `${c.viavel}|${c.data ?? "-"}|${c.decisaoRecesso ?? "-"}|${c.fusao
          .map((g) => g.join("+"))
          .join(",")}`
    );
    expect(new Set(chaves).size).toBe(chaves.length);
  });

  it("backlog completo respeita o teto duro de 16 cenários", () => {
    const r = simularCenariosPlano({
      dupla: mkDupla({ iniciada_em: "2025-10-01", encontros: [] }),
      eventos: EVENTOS,
      hoje: new Date("2025-11-25T12:00:00-03:00"),
    });
    expect(r.cenarios.length).toBeLessThanOrEqual(16);
  });

  it("menor fricção: o caminho que menos muda, com todos os passos", () => {
    const r = simularCenariosPlano({
      dupla: dupla4(),
      eventos: EVENTOS,
      hoje: new Date("2025-11-25T12:00:00-03:00"),
    });
    expect(r.menorFriccao).not.toBeNull();
    const c = r.menorFriccao!.cenario;
    expect(c.viavel).toBe(true);
    expect(r.menorFriccao!.passos.length).toBeGreaterThan(0);
    expect(r.menorFriccao!.passos[0].data).toBeTruthy();
    const menor = Math.min(
      ...r.cenarios.filter((x) => x.viavel).map(friccaoDoCenario)
    );
    expect(friccaoDoCenario(c)).toBe(menor);
    expect(c.data! <= "2026-01-20").toBe(true);
    // exigencias nomeiam só o que o caminho realmente pede
    const ex = exigenciasDoCenario(c);
    expect(ex.every((x) => typeof x === "string")).toBe(true);
  });

  it("fusão só junta números vizinhos: 8º marcado não vira par 7+9", () => {
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      encontros: [
        ...[1, 2, 3, 4].map((n, i) =>
          encRealizado(n, CICLO_16.filter((e) => e.tipo === "encontro")[i].data!)
        ),
        // o 8º já está marcado: fica travado e não entra na fusão
        encAgendado(8, "2026-01-08"),
      ],
    });
    const r = simularCenariosPlano({
      dupla,
      eventos: EVENTOS,
      hoje: new Date("2025-11-25T12:00:00-03:00"),
    });
    for (const c of r.cenarios)
      for (const g of c.fusao)
        expect(g[1]).toBe(g[0] + 1);
    expect(
      r.cenarios.some((c) => c.fusao.some((g) => g.includes(7) && g.includes(9)))
    ).toBe(false);
  });

  it("testa a partição deslocada: com 5º a 8º móveis, o par 6+7 entra na matriz", () => {
    const r = simularCenariosPlano({
      dupla: dupla4(),
      eventos: EVENTOS,
      hoje: new Date("2025-11-25T12:00:00-03:00"),
    });
    expect(
      r.cenarios.some((c) => c.fusao.length === 1 && c.fusao[0].join(",") === "6,7")
    ).toBe(true);
    // nenhuma partição inventa grupo fora de ordem ou com buraco
    for (const c of r.cenarios)
      for (const g of c.fusao) {
        expect(g).toEqual([...g].sort((a, b) => a - b));
        for (let i = 1; i < g.length; i++) expect(g[i]).toBe(g[i - 1] + 1);
      }
  });

  it("a fusão reduz sessões e aparece no cenário", () => {
    const r = simularCenariosPlano({
      dupla: dupla4(),
      eventos: EVENTOS,
      hoje: new Date("2025-11-25T12:00:00-03:00"),
    });
    const base = r.cenarios.find((c) => c.id === "base")!;
    const fusao = r.cenarios.find((c) => c.id === "fusao_pares")!;
    expect(base.fusao).toEqual([]);
    expect(fusao.fusao.length).toBeGreaterThan(0);
    expect(fusao.sessoes).toBeLessThan(base.sessoes);
  });

  it("sem dupla aplicável devolve o motivo, sem inventar cenário", () => {
    const r = simularCenariosPlano({
      dupla: mkDupla({ trilha: "especialista" }),
      eventos: EVENTOS,
      hoje: new Date("2025-11-25T12:00:00-03:00"),
    });
    expect(r.melhor).toBeNull();
    expect(r.cenarios).toHaveLength(1);
    expect(r.cenarios[0].estado).toBe("nao_aplicavel");
    expect(r.cenarios[0].observacao).toBeTruthy();
  });
});
