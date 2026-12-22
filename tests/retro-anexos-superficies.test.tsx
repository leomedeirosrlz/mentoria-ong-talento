// @vitest-environment jsdom

// E1/T2 (render): resumo-anexos sai SEM aspas na cena editorial — nunca
// como fala literal do mentor. O controle (trecho manual, sem origem)
// segue entre aspas, como sempre.
import { afterEach, describe, expect, it } from "vitest";
import { CenaRegistrosEditorial } from "@/components/retrospectiva/cenas-agregadas";
import type { TelaAgregada } from "@/lib/retrospectiva-agregada-telas";
import { montar } from "./dom";

function tela(origem: "resumo-anexos" | "resumo-notas" | undefined) {
  return {
    tipo: "registros",
    papel: "mentor",
    etapa: "registros",
    indiceCapitulo: 0,
    trilha: "dpp",
    tituloAcessivel: "Momentos que mais marcaram",
    chavesOrigem: [],
    registros: {
      tipo: "registros",
      sessao: false,
      origem,
      encontros: [
        {
          numero: 1,
          trechos: [
            {
              rotulo: "Currículo reescrito",
              texto: "Você ajudou a destravar o resumo do currículo.",
            },
          ],
        },
      ],
    },
  } as unknown as Extract<TelaAgregada, { tipo: "registros" }>;
}

const montadas: { desmontar: () => void }[] = [];
afterEach(() => {
  for (const m of montadas.splice(0)) m.desmontar();
});

describe("CenaRegistrosEditorial com origem de resumo", () => {
  it("resumo-anexos: texto corrido com rótulo, zero aspas", () => {
    const { alvo, desmontar } = montar(
      <CenaRegistrosEditorial tela={tela("resumo-anexos")} parado={false} />,
    );
    montadas.push({ desmontar });
    const texto = alvo.textContent ?? "";
    expect(texto).toContain("Currículo reescrito");
    expect(texto).toContain("Você ajudou a destravar o resumo do currículo.");
    expect(texto).not.toContain("“Você ajudou");
    expect(texto).not.toContain("”");
  });

  it("controle manual: trecho sem origem segue entre aspas", () => {
    const { alvo, desmontar } = montar(
      <CenaRegistrosEditorial tela={tela(undefined)} parado={false} />,
    );
    montadas.push({ desmontar });
    expect(alvo.textContent ?? "").toContain("“Você ajudou a destravar");
  });
});
