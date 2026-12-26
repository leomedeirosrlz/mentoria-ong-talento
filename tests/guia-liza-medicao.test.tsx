// @vitest-environment jsdom

// A demonstração não envia nada, então a sequência de eventos de cada
// formato (página e fala) é provada aqui, com o componente de verdade.

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const track = vi.fn();
vi.mock("@/components/produto-telemetry", () => ({
  trackProduto: (...a: unknown[]) => track(...a),
}));
let caminho = "/jovem";
vi.mock("next/navigation", () => ({
  usePathname: () => caminho,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("@/lib/toast", () => ({ toast: { info: vi.fn() } }));
vi.mock("@/components/liza/liza-blob", () => ({ LizaBlob: () => null }));
vi.mock("next/dynamic", async () => {
  const motor = await import("@/components/guia-liza/motor");
  return {
    default: (carrega: () => Promise<unknown>) =>
      String(carrega).includes("motor") ? motor.GuiaLiza : () => null,
  };
});

import { GuiaAoChegar } from "@/components/guia-liza/gatilhos";
import { GuiaLizaHost } from "@/components/guia-liza/host";
import { DicaLiza } from "@/components/guia-liza/dica";
import { marcarAcaoFeita } from "@/components/guia-liza/loja";
import { botao, clicar, montar } from "./dom";

/** [ev, passo, n, de] de cada evento, conferindo o resto do contrato */
const eventos = () =>
  track.mock.calls.map(([acao, meta, superficie]) => {
    expect([acao, superficie]).toEqual(["dialog", "guia_liza"]);
    expect(Object.keys(meta).sort()).toEqual(
      ["de", "ev", "guia", "n", "origem", "passo"]
    );
    return `${meta.ev}:${meta.passo}:${meta.n}/${meta.de}:${meta.origem}`;
  });

const passa = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
  track.mockClear();
  localStorage.clear();
  sessionStorage.clear();
  caminho = "/jovem";
  window.history.replaceState(null, "", "/jovem");
  // jsdom não mede nada: sem tamanho, todo alvo seria invisível
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(10, 100, 200, 40)
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

const tela = (pessoa: string) => (
  <>
    <div data-guia="jovem-proximo">próximo</div>
    <div data-guia="jovem-fazer">fazer</div>
    <GuiaLizaHost pessoa={pessoa} demo={false} />
    <GuiaAoChegar guia="jovem-inicio" fatos={{ encontrosRealizados: 0 }} />
  </>
);

const tocar = (rotulo: string) =>
  act(async () => clicar(botao(document.body, rotulo)));

describe("guia na página", () => {
  it("abriu, passo e concluiu", async () => {
    const { desmontar } = montar(tela("p1"));
    await passa(2000);
    await tocar("Próximo");
    await passa(100);
    await tocar("Entendi");
    await passa(100);
    expect(eventos()).toEqual([
      "abriu:proximo:1/2:auto",
      "passo:fazer:2/2:auto",
      "concluiu:fazer:2/2:auto",
    ]);
    desmontar();
  });

  it("Pular conta como pulou, uma vez", async () => {
    const { desmontar } = montar(tela("p2"));
    await passa(2000);
    await tocar("Pular");
    await passa(100);
    desmontar();
    await passa(100);
    expect(eventos()).toEqual([
      "abriu:proximo:1/2:auto",
      "pulou:proximo:1/2:auto",
    ]);
  });

  it("navegar pra fora conta como pulou", async () => {
    const { atualizar, desmontar } = montar(tela("p3"));
    await passa(2000);
    caminho = "/jovem/agenda";
    atualizar(tela("p3"));
    await passa(100);
    expect(eventos().map((e) => e.split(":")[0])).toEqual(["abriu", "pulou"]);
    desmontar();
  });
});

describe("fala no formulário", () => {
  const form = (parada: string) => (
    <DicaLiza guia="registrar" parada={parada} fatos={{ registros: 0 }} />
  );
  // a memória em reserva vive entre casos: cada um com a sua pessoa
  const host = (pessoa: string) =>
    montar(<GuiaLizaHost pessoa={pessoa} demo={false} />);

  it("um abriu por formulário, passo a cada etapa, concluiu ao salvar", async () => {
    const h = host("m1");
    const f = montar(form("1"));
    f.atualizar(form("2"));
    f.atualizar(form("3"));
    act(() => marcarAcaoFeita("registrar"));
    f.desmontar();
    await passa(100);
    expect(eventos()).toEqual([
      "abriu:1:1/3:auto",
      "passo:2:2/3:auto",
      "passo:3:3/3:auto",
      "concluiu:3:3/3:auto",
    ]);
    h.desmontar();
  });

  it("fechar o formulário antes é pulou", async () => {
    const h = host("m2");
    const f = montar(form("1"));
    f.desmontar();
    await passa(100);
    expect(eventos()).toEqual(["abriu:1:1/3:auto", "pulou:1:1/3:auto"]);
    h.desmontar();
  });
});
