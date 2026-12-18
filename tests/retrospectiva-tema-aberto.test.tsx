// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { obterCenasAgregadasDemo } from "@/components/retrospectiva/fixtures-demo";
import { StoriesPlayerAgregado } from "@/components/retrospectiva/stories-player-agregado";
import { clicar, montar } from "./dom";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/retrospectiva/shader-canvas", () => ({
  RetroShaderCanvas: () => null,
}));

let desmontar: (() => void) | undefined;
afterEach(() => {
  desmontar?.();
  desmontar = undefined;
  vi.restoreAllMocks();
});

describe("tema aberto nos assuntos", () => {
  it("não trava o story: a seta avança e o Esc só fecha o tema", async () => {
    const m = montar(
      <StoriesPlayerAgregado
        cenas={obterCenasAgregadasDemo("agregado-jovem")}
        telaInicial="assuntos"
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});
    const palco = m.alvo.querySelector("main")!;
    const agora = vi.spyOn(performance, "now");
    let ms = 5000;
    const tecla = async (key: string) => {
      ms += 800;
      agora.mockReturnValue(ms);
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      });
    };
    const posicao = () =>
      palco.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow");
    const explorar = () => palco.querySelector("[data-tema-aberto]");
    const abrirTema = async () => {
      const linha = palco.querySelector<HTMLButtonElement>("button[data-assunto]");
      expect(linha).toBeTruthy();
      await act(async () => clicar(linha!));
      expect(explorar()?.getAttribute("data-tema-aberto")).toBe("true");
    };

    // A primeira seta entrega a resposta da pergunta.
    if (!explorar()) await tecla("ArrowRight");
    const inicio = posicao();
    await abrirTema();

    await tecla("Escape");
    expect(explorar()?.getAttribute("data-tema-aberto")).toBe("false");
    expect(posicao()).toBe(inicio);

    await abrirTema();
    await tecla("ArrowRight");
    expect(Number(posicao())).toBe(Number(inicio) + 1);
  });
});
