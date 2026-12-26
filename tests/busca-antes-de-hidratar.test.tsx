// @vitest-environment jsdom

// Texto digitado na busca antes da hidratação não pode sumir: o campo vem do
// servidor, a pessoa digita, e só depois o React assume.

import { act, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Input } from "@/components/ui/input";
import { useBuscaAntesDeHidratar } from "@/lib/use-busca-antes-de-hidratar";
import "./dom";

function Busca({ inicial = "" }: { inicial?: string }) {
  const [busca, setBusca] = useState(inicial);
  const ref = useBuscaAntesDeHidratar(setBusca);
  const [n, setN] = useState(0);
  return (
    <>
      <Input
        ref={ref}
        type="search"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />
      <button type="button" onClick={() => setN(n + 1)}>
        redesenhar
      </button>
      <output>{busca}</output>
    </>
  );
}

function hidratarDepoisDeDigitar(inicial: string, digitado: string | null) {
  const alvo = document.createElement("div");
  document.body.appendChild(alvo);
  alvo.innerHTML = renderToString(<Busca inicial={inicial} />);
  const input = alvo.querySelector("input")!;
  // sem evento: é o que acontece quando ainda não há quem escute
  if (digitado != null) input.value = digitado;
  act(() => {
    hydrateRoot(alvo, <Busca inicial={inicial} />);
  });
  // um render qualquer depois: é ele que apagava o texto
  act(() => alvo.querySelector("button")!.click());
  return {
    campo: alvo.querySelector("input")!.value,
    filtro: alvo.querySelector("output")!.textContent,
  };
}

describe("busca digitada antes de a página ficar pronta", () => {
  it("o texto fica no campo e vira filtro", () => {
    expect(hidratarDepoisDeDigitar("", "maria")).toEqual({
      campo: "maria",
      filtro: "maria",
    });
  });

  it("vale por cima do termo que veio na URL", () => {
    expect(hidratarDepoisDeDigitar("ana", "anabel")).toEqual({
      campo: "anabel",
      filtro: "anabel",
    });
  });

  it("sem digitação, o termo inicial fica como está", () => {
    expect(hidratarDepoisDeDigitar("ana", null)).toEqual({
      campo: "ana",
      filtro: "ana",
    });
  });
});
