// @vitest-environment jsdom

// Quem chega por `#registrar-{id}` (lista de duplas, agenda, lembrete) monta
// o card já aberto. Sem a rolagem o formulário nasce abaixo da dobra e a tela
// parece não ter respondido ao toque.

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RegistroInline } from "@/components/registro-inline";
import { montar } from "./dom";

const rolar = vi.fn();

const Card = ({ id }: { id: string }) => (
  <RegistroInline encontroId={id}>
    <div id={`registrar-${id}`}>card</div>
  </RegistroInline>
);

const proximoQuadro = () =>
  act(async () => {
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  });

beforeEach(() => {
  rolar.mockClear();
  // em HTMLElement: é onde o tests/dom já põe o dublê
  HTMLElement.prototype.scrollIntoView = rolar;
  window.matchMedia = vi.fn().mockReturnValue({ matches: true });
});

afterEach(() => {
  window.history.pushState(null, "", window.location.pathname);
});

describe("RegistroInline: chegar pela âncora", () => {
  it("rola até o card que já monta aberto", async () => {
    window.history.pushState(null, "", "#registrar-e1");
    const { desmontar } = montar(<Card id="e1" />);
    await proximoQuadro();
    expect(rolar).toHaveBeenCalledTimes(1);
    expect((rolar.mock.instances[0] as unknown as Element).id).toBe("registrar-e1");
    desmontar();
  });

  it("não rola quando a âncora é de outro encontro", async () => {
    window.history.pushState(null, "", "#registrar-e2");
    const { desmontar } = montar(<Card id="e1" />);
    await proximoQuadro();
    expect(rolar).not.toHaveBeenCalled();
    desmontar();
  });
});
