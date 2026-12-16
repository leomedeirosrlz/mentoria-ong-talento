// @vitest-environment jsdom
import { act } from "react";
import { motionValue } from "motion/react";
import { describe, expect, it } from "vitest";
import {
  CenaNumerosTrilha,
  CenaTempoJuntos,
  DURACAO_CONTAGEM_MS,
  duracaoCenaTempoJuntosMs,
  periodoPorExtenso,
  pontosAcesos,
  posicoesDaRede,
  reguaDaCaneta,
  trilhaDaRede,
  rotulosDaRede,
} from "@/components/retrospectiva/cena-encontros";
import { passoDaContagem } from "@/components/retrospectiva/numero-vivo";
import { Ingressos } from "@/components/retrospectiva/ingressos";
import { TempoDaCena } from "@/components/retrospectiva/use-batida";
import {
  mesesEntre,
  normalizarMesesCalendario,
} from "@/components/retrospectiva/calendario-dados";
import type { TelaAgregada } from "@/lib/retrospectiva-agregada-telas";
import { montar } from "./dom";

type Numeros = Extract<TelaAgregada, { tipo: "numeros_trilha" }>;
type Juntos = Extract<TelaAgregada, { tipo: "tempo_juntos" }>;

function telaNumeros(n: number, especialista = false): Numeros {
  return {
    id: "n",
    etapa: "encontros",
    indiceCapitulo: 0,
    trilha: especialista ? "especialista" : "dpp",
    papel: "jovem",
    tituloAcessivel: "Encontros",
    chavesOrigem: [],
    tipo: "numeros_trilha",
    destaque: "total",
    numeros: {
      tipo: "numeros",
      realizados: n,
      total: n,
      duracao: null,
      sessao: especialista,
    },
    trilhaMomento: {
      tipo: "trilha",
      total: n,
      sessao: especialista,
      encontros: Array.from({ length: n }, (_, i) => ({
        numero: i + 1,
        data: `2026-02-${String(12 + i).padStart(2, "0")}`,
        tema: especialista ? `Sessão sobre tema ${i + 1}` : null,
        avaliacao: null,
      })),
    },
    copies: [],
  } as unknown as Numeros;
}

const juntos = {
  id: "j",
  etapa: "tempo_juntos",
  indiceCapitulo: 0,
  trilha: "dpp",
  papel: "jovem",
  tituloAcessivel: "Quanto tempo durou a mentoria",
  chavesOrigem: [],
  tipo: "tempo_juntos",
  inicio: "2026-02-12",
  fim: "2026-10-29",
  datas: ["2026-02-12", "2026-10-29"],
  duracao: { dias: 259, semanas: 37, meses: 8 },
} as unknown as Juntos;

describe("rede de encontros", () => {
  it("acende um ponto por número que o contador mostra, de 0 ao total", () => {
    const visto: number[] = [];
    for (let ms = 0; ms <= 600 + DURACAO_CONTAGEM_MS + 200; ms += 16) {
      const a = pontosAcesos(ms, 14);
      expect(a).toBe(passoDaContagem(ms, 14, DURACAO_CONTAGEM_MS).atual);
      if (visto.at(-1) !== a) visto.push(a);
    }
    expect(visto).toEqual(Array.from({ length: 15 }, (_, i) => i));
    expect(pontosAcesos(0, 14)).toBe(0);
    expect(pontosAcesos(600 + DURACAO_CONTAGEM_MS, 14)).toBe(14);
  });

  it("monta posições determinísticas e dentro da área para 1 a 40 encontros", () => {
    for (const n of [1, 2, 9, 14, 27, 40]) {
      const a = posicoesDaRede(n);
      expect(a.pontos).toHaveLength(n);
      expect(posicoesDaRede(n)).toEqual(a);
      for (const p of a.pontos) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(320);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(a.altura);
      }
    }
  });

  it("a caneta chega em cada ponto exatamente quando o contador marca o número", () => {
    const { pontos } = posicoesDaRede(14);
    const regua = reguaDaCaneta(pontos);
    expect(regua(0.99)).toBe(0);
    expect(regua(14)).toBe(1);
    let anterior = 0;
    for (let p = 1; p <= 14; p += 0.01) {
      const v = regua(p);
      expect(v).toBeGreaterThanOrEqual(anterior);
      anterior = v;
    }
    expect(regua(7)).toBeGreaterThan(regua(6.99));
    // Um único traço, sem recomeços: um "M" só.
    expect(trilhaDaRede(pontos).match(/M/g)).toHaveLength(1);
  });

  it("rotula as pontas sem inventar datas", () => {
    expect(rotulosDaRede(14, "2026-02-12", "2026-10-29T10:00:00Z")).toEqual({
      primeiro: "1º encontro · 12 fev",
      ultimo: "14º · 29 out",
    });
    expect(rotulosDaRede(1, "2026-02-12", "2026-02-12").ultimo).toBeNull();
    expect(rotulosDaRede(3, null, null)).toEqual({
      primeiro: "1º encontro",
      ultimo: "3º encontro",
    });
    expect(rotulosDaRede(3, "2025-11-03", "2026-01-20").ultimo).toBe(
      "3º · 20 jan 2026",
    );
  });

  it("liga os pontos ao relógio da cena e entrega tudo aceso quando parado", () => {
    const tempo = motionValue(5000);
    const com = (parado: boolean) => (
      <TempoDaCena.Provider value={tempo}>
        <CenaNumerosTrilha tela={telaNumeros(14)} parado={parado} />
      </TempoDaCena.Provider>
    );
    const m = montar(com(false));
    try {
      const acesos = () => m.alvo.querySelectorAll("circle[data-ponto][data-acesa]").length;
      expect(m.alvo.querySelectorAll("[data-ponto]")).toHaveLength(14);
      expect(acesos()).toBe(0);
      for (let i = 1; i <= 120; i++) act(() => tempo.set(5000 + i * 16));
      const meio = acesos();
      expect(meio).toBeGreaterThan(0);
      expect(meio).toBeLessThan(14);
      expect(m.alvo.querySelector("[data-numero]")?.getAttribute("data-exibindo")).toBe(String(meio));
      act(() => tempo.set(5000 + 600 + DURACAO_CONTAGEM_MS + 800));
      expect(acesos()).toBe(14);
      expect(m.alvo.textContent).toContain("1º encontro · 12 fev");
      expect(m.alvo.textContent).toContain("14º · 25 fev");
    } finally {
      m.desmontar();
    }
    const quieto = montar(com(true));
    try {
      expect(quieto.alvo.querySelectorAll("circle[data-ponto][data-acesa]")).toHaveLength(14);
    } finally {
      quieto.desmontar();
    }
  });
});

describe("sessões e assuntos", () => {
  it("sessões usam canhoto numerado e não repetem ícones dos assuntos", () => {
    const sessoes = montar(
      <Ingressos temas={["Primeiros planos", "Publicação final"]} sessao parado />,
    );
    const assuntos = montar(
      <Ingressos temas={["Primeiros planos", "Publicação final"]} sessao={false} parado />,
    );
    try {
      expect(sessoes.alvo.querySelectorAll("svg")).toHaveLength(0);
      expect(sessoes.alvo.textContent).toContain("Sessão1");
      expect(sessoes.alvo.textContent).toContain("Sessão2");
      expect(assuntos.alvo.querySelectorAll("svg").length).toBeGreaterThan(0);
    } finally {
      sessoes.desmontar();
      assuntos.desmontar();
    }
  });

  it("a cena de sessões troca o avião pela porta entreaberta", () => {
    const m = montar(<CenaNumerosTrilha tela={telaNumeros(3, true)} parado />);
    try {
      expect(m.alvo.querySelector("[data-arte-encontros]")?.getAttribute("data-arte-encontros")).toBe("porta");
      expect(m.alvo.querySelector("[data-rede-encontros]")).toBeNull();
    } finally {
      m.desmontar();
    }
  });
});

describe("cena do tempo juntos", () => {
  it("percorre todos os meses de fevereiro a outubro (9 folhas)", () => {
    const meses = mesesEntre("2026-02-12", "2026-10-29");
    expect(meses).toHaveLength(9);
    expect(normalizarMesesCalendario(meses).map((d) => d.dia)).toEqual([
      "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT",
    ]);
    expect(mesesEntre("2025-11-03", "2026-02-01")).toHaveLength(4);
    expect(mesesEntre("2026-10-01", "2026-02-01")).toEqual([]);
  });

  it("fecha com '8 meses' de mentoria e o período por extenso", () => {
    const m = montar(<CenaTempoJuntos tela={juntos} parado />);
    try {
      expect(m.alvo.querySelector("h2")?.textContent).toContain("8 meses");
      expect(m.alvo.textContent).toContain("de mentoria, de fevereiro a outubro.");
      expect(m.alvo.querySelector("[data-calendario-folhas]")?.getAttribute("data-calendario-folhas")).toBe("9");
    } finally {
      m.desmontar();
    }
    expect(periodoPorExtenso("2025-11-03", "2026-02-10")).toBe("de novembro de 2025 a fevereiro de 2026");
    expect(periodoPorExtenso("2026-02-03", "2026-02-20")).toBe("em fevereiro");
  });

  it("declara a duração que a cena precisa", () => {
    expect(duracaoCenaTempoJuntosMs(juntos)).toBeGreaterThanOrEqual(4800);
  });
});
