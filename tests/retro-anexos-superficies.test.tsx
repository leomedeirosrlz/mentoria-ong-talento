// @vitest-environment jsdom

// E1/T2 (render): resumo-anexos sai SEM aspas na cena editorial — nunca
// como fala literal do mentor. O controle (trecho manual, sem origem)
// segue entre aspas, como sempre.
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/actions-retrospectiva-fila", () => ({
  aprovarRetrospectiva: vi.fn(async () => ({ ok: true as const })),
  publicarRetrospectiva: vi.fn(async () => ({ ok: true as const })),
  rejeitarRetrospectiva: vi.fn(async () => ({ ok: true as const })),
  omitirConectorRetrospectiva: vi.fn(async () => ({ ok: true as const })),
  regenerarRetrospectiva: vi.fn(async () => ({ ok: true as const })),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
}));

import { CenaRegistrosEditorial } from "@/components/retrospectiva/cenas-agregadas";
import { AvisoAnexosNaFila } from "@/components/retrospectiva/fila-revisao";
import type { CenaSpec } from "@/lib/retrospectiva-edicao-cenas";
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

  it("E1/T3: aviso da fila nomeia capítulo e encontros do anexo (fixture sintético)", () => {
    const sequencia = [
      {
        tipo: "momento",
        chave: "momento:0:registros:0",
        indiceCapitulo: 0,
        tipoMomento: "registros",
        momento: {
          tipo: "registros",
          sessao: false,
          origem: "resumo-anexos",
          encontros: [{ numero: 2, trechos: [{ rotulo: "T", texto: "x" }] }, { numero: 5, trechos: [] }],
        },
      },
      {
        tipo: "momento",
        chave: "momento:1:registros:0",
        indiceCapitulo: 1,
        tipoMomento: "registros",
        momento: {
          tipo: "registros",
          sessao: false,
          origem: "resumo-notas",
          encontros: [{ numero: 1, trechos: [] }],
        },
      },
    ] as unknown as CenaSpec[];
    const { alvo, desmontar } = montar(<AvisoAnexosNaFila sequencia={sequencia} />);
    montadas.push({ desmontar });
    const texto = alvo.textContent ?? "";
    expect(texto).toContain("Documento de anexo usado nos resumos");
    expect(texto).toContain("capítulo 1 (encontros 2, 5)");
    // capítulo de notas não entra no aviso
    expect(texto).not.toContain("capítulo 2");
  });

  it("E1/T3: sem anexo, o aviso não renderiza nada", () => {
    const { alvo, desmontar } = montar(<AvisoAnexosNaFila sequencia={[]} />);
    montadas.push({ desmontar });
    expect(alvo.textContent).toBe("");
  });

  it("controle manual: trecho sem origem segue entre aspas", () => {
    const { alvo, desmontar } = montar(
      <CenaRegistrosEditorial tela={tela(undefined)} parado={false} />,
    );
    montadas.push({ desmontar });
    expect(alvo.textContent ?? "").toContain("“Você ajudou a destravar");
  });
});
