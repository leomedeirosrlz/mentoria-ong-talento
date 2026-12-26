// @vitest-environment jsdom

// spec 042 — o que é "conquista nova" neste aparelho: conjunto de chaves por
// pessoa, primeira visita em silêncio, base por fonte, degrau novo, correção
// que tira e devolve, várias de uma vez, storage indisponível e demo; mais o
// cartão e a abertura sozinha só depois de ação própria.

import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/actions-selos", () => ({ salvarSelosDoPerfil: vi.fn() }));
vi.mock("@/lib/demo/shared", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/demo/shared")>()),
  demoAtivoClient: vi.fn(() => false),
}));

import { ConquistasNovas } from "@/components/conquistas/conquistas-novas";
import {
  conferir,
  festaDaDemo,
  festasDoJovem,
  marcarVistas,
  placarDaEstante,
  type Fonte,
} from "@/components/conquistas/novas";
import { marcaAcaoPropria } from "@/lib/acao-propria";
import type {
  Conquista,
  ConquistaFutura,
  NiveisJornada,
  NivelChave,
} from "@/lib/conquistas";
import { demoAtivoClient } from "@/lib/demo/shared";
import { botao, clicar, esperar, montar } from "./dom";

const tom = { cor: "c", tinta: "t" };
const peca = (chave: string, over: Partial<Conquista> = {}): Conquista => ({
  chave,
  titulo: chave,
  detalhe: "feito",
  data: null,
  criterio: "c",
  glifo: { tipo: "phosphor", nome: "flag" },
  tom,
  ...over,
});
const presenca = (tier: number) =>
  peca(`conta:presenca-${tier}`, {
    familia: "presenca",
    tier,
    raridade: tier === 1 ? "inicial" : "constancia",
  });
const nivel = (ganhas: NivelChave[]): NiveisJornada => ({
  faixas: (["inicio", "constancia"] as const).map((chave) => ({
    chave,
    titulo: chave,
    criterio: "c",
    detalhe: "d",
    estado: ganhas.includes(chave) ? "ganho" : "futuro",
    data: null,
    glifo: { tipo: "nivel", chave },
    tom,
  })),
  atual: ganhas.at(-1) ?? null,
  proximo: null,
  diasDePrograma: 1,
  parada: null,
  sessao: false,
});

const F: Fonte[] = ["encontros", "avaliacoes"];
const chaves = (l: { chave: string }[]) => l.map((f) => f.chave);

/** primeira visita com estas peças: a memória de partida */
const base = (c: Conquista[], n: NiveisJornada | null = null, fontes = F) =>
  conferir(null, festasDoJovem(c, n), fontes).memoria;

describe("conferir: o que é novo", () => {
  it("primeira visita guarda em silêncio", () => {
    const r = conferir(null, festasDoJovem([peca("marco:primeiro")], null), F);
    expect(r.novas).toEqual([]);
    expect(r.memoria.vistas).toContain("marco:primeiro");
  });

  it("degrau novo é conquista nova; o de baixo já conta como visto", () => {
    const m = base([]);
    const um = conferir(m, festasDoJovem([presenca(2)], null), F);
    expect(chaves(um.novas)).toEqual(["conta:presenca-2"]);
    const visto = marcarVistas(um.memoria, um.novas);
    // correção derruba para o degrau 1 e depois devolve o 2: sem festa
    for (const tier of [1, 2])
      expect(
        conferir(visto, festasDoJovem([presenca(tier)], null), F).novas
      ).toEqual([]);
  });

  it("enquanto não abre, continua nova", () => {
    const festas = festasDoJovem([peca("marco:primeiro")], null);
    const a = conferir(base([]), festas, F);
    expect(chaves(conferir(a.memoria, festas, F).novas)).toEqual([
      "marco:primeiro",
    ]);
  });

  it("várias: a mais rara primeiro e o mesmo momento vira uma festa só", () => {
    const r = conferir(
      base([]),
      festasDoJovem(
        [peca("conta:avaliacoes"), peca("marco:primeiro")],
        nivel(["inicio", "constancia"])
      ),
      F
    );
    expect(chaves(r.novas)).toEqual([
      "nivel:constancia",
      "marco:primeiro",
      "conta:avaliacoes",
    ]);
    expect(r.novas[1].tambem).toContain("nivel:inicio");
  });

  it("fonte vista pela primeira vez entra em silêncio (materiais, depois perfil)", () => {
    // materiais não lê a ficha; o perfil lê, e nada daquilo é novidade
    const m = base([peca("marco:primeiro")]);
    const perfil = [peca("marco:primeiro"), peca("perfil:completo-1")];
    const r = conferir(m, festasDoJovem(perfil, null), [...F, "perfil"]);
    expect(r.novas).toEqual([]);
    expect(r.memoria.vistas).toContain("perfil:completo-1");
  });

  it("fonte que falhou e voltou não repete o que já viu", () => {
    const inst = peca("inst:visao");
    const m = base([inst], null, [...F, "jornada"]);
    const fora = conferir(m, festasDoJovem([], null), F);
    expect(
      conferir(fora.memoria, festasDoJovem([inst], null), [...F, "jornada"])
        .novas
    ).toEqual([]);
  });

  it("demo: uma peça fixa, o nível", () => {
    const festas = festasDoJovem(
      [peca("marco:primeiro")],
      nivel(["inicio", "constancia"])
    );
    expect(chaves(festaDaDemo(festas))).toEqual(["nivel:constancia"]);
    expect(festaDaDemo([])).toEqual([]);
  });

  it("placar: família ganha não conta de novo pelo degrau que falta", () => {
    const futura = (chave: string, familia?: "presenca") =>
      ({ chave, familia }) as ConquistaFutura;
    expect(
      placarDaEstante(
        [presenca(1)],
        [futura("conta:presenca-2", "presenca"), futura("marco:metade")]
      )
    ).toEqual({ ganhas: 1, total: 2 });
  });
});

describe("ConquistasNovas: cartão e abertura", () => {
  const K = "realiza:conquistas:j1";
  const monta = (c: Conquista[]) =>
    montar(<ConquistasNovas dono="j1" conquistas={c} nivel={null} fontes={F} />);
  const dialogo = () => document.querySelector("[role=dialog]");

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.body.innerHTML = "";
    vi.mocked(demoAtivoClient).mockReturnValue(false);
  });

  it("primeira visita: nada na tela", async () => {
    const t = monta([peca("marco:primeiro")]);
    await esperar(120);
    expect(t.alvo.textContent).toBe("");
    expect(localStorage.getItem(K)).toContain("marco:primeiro");
    t.desmontar();
  });

  it("fora de ação própria: cartão; abre no toque e não volta", async () => {
    localStorage.setItem(K, JSON.stringify(base([])));
    const t = monta([peca("marco:primeiro")]);
    await esperar(120);
    expect(t.alvo.textContent).toContain("Conquista nova");
    expect(dialogo()).toBeNull();
    act(() => clicar(botao(t.alvo, "Conquista nova")));
    await esperar(60);
    expect(dialogo()?.textContent).toContain("marco:primeiro");
    t.desmontar();
    const outra = monta([peca("marco:primeiro")]);
    await esperar(120);
    expect(outra.alvo.textContent).toBe("");
    outra.desmontar();
  });

  it("logo depois de ação própria abre sozinha", async () => {
    localStorage.setItem(K, JSON.stringify(base([])));
    marcaAcaoPropria();
    const t = monta([peca("marco:primeiro")]);
    await esperar(120);
    expect(dialogo()).not.toBeNull();
    t.desmontar();
  });

  it("nunca por cima de outra janela", async () => {
    localStorage.setItem(K, JSON.stringify(base([])));
    document.body.innerHTML = '<div role="dialog">cadastro</div>';
    marcaAcaoPropria();
    const t = monta([peca("marco:primeiro")]);
    await esperar(120);
    expect(t.alvo.textContent).toContain("Conquista nova");
    expect(document.querySelectorAll("[role=dialog]")).toHaveLength(1);
    t.desmontar();
  });

  it("demo: chega esperando o toque e não grava no localStorage", async () => {
    vi.mocked(demoAtivoClient).mockReturnValue(true);
    marcaAcaoPropria();
    const t = monta([peca("marco:primeiro")]);
    await esperar(120);
    expect(t.alvo.textContent).toContain("Conquista nova");
    expect(dialogo()).toBeNull();
    expect(localStorage.getItem(K)).toBeNull();
    t.desmontar();
  });

  it("storage indisponível: silêncio", async () => {
    const spy = vi
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("sem storage");
      });
    const t = monta([peca("marco:primeiro")]);
    await esperar(120);
    expect(t.alvo.textContent).toBe("");
    t.desmontar();
    spy.mockRestore();
  });
});
