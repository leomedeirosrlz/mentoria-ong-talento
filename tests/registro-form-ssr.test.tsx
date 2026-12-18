import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { REGISTRO_DURACAO_OPCOES, RegistroForm } from "@/components/registro-form";
import type { PassoGuia } from "@/lib/ciclo";
import { mkRegistro } from "./helpers";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/lib/actions", () => ({ salvarRegistro: vi.fn() }));
vi.mock("@/lib/tentativa-registro", () => ({
  iniciarTentativa: vi.fn(async () => null),
  atualizarTentativa: vi.fn(),
  concluirTentativa: vi.fn(),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

const PASSO: PassoGuia = {
  id: "ev-3",
  numero: 3,
  titulo: "Declaração de Visão e metas SMART",
  data: "2025-10-21",
  fase: "Fase 1",
  instrumentos: ["PDM", "Modelo SMART"],
  observacao: null,
};

function renderForm(props: Partial<Parameters<typeof RegistroForm>[0]> = {}) {
  return renderToStaticMarkup(
    <RegistroForm
      encontroId="e-3"
      duplaId="d-1"
      evento={PASSO}
      trilha="dpp"
      combinadosPendentes={[]}
      combinadosDoRegistro={[]}
      cobertura={[{ numero: 4, titulo: "Fechamento da construção do PDM" }]}
      {...props}
    />
  );
}

describe("registro com roteiro (036)", () => {
  it("usa tema e instrumentos do roteiro sem cobrar campos primários", () => {
    const html = renderForm();

    expect(html).toContain('name="tema_roteiro"');
    expect(html).toContain("Declaração de Visão e metas SMART");
    expect(html).toContain('name="ferramenta_roteiro"');
    expect(html).toContain("PDM, Modelo SMART");
    expect(html).not.toContain('for="tema"');
    expect(html).not.toContain("Instrumento utilizado");
  });

  it("oferece durações longas e próximo passo como escolhas visíveis", () => {
    const html = renderForm();

    expect(REGISTRO_DURACAO_OPCOES["150"]).toBe("2h30");
    expect(REGISTRO_DURACAO_OPCOES["180"]).toBe("3h");
    expect(REGISTRO_DURACAO_OPCOES["240"]).toBe("4h");
    expect((html.match(/name="proximo_passo"/g) ?? [])).toHaveLength(6);
    expect(html).toContain("Continuar normalmente");
    expect(html).toContain("Acompanhar de perto");
    expect(html).not.toContain("proximo-passo-select");
    expect(html).not.toContain('role="radiogroup"');
  });

  it("remove copy técnica de evidências e explica cobertura sem trecho confuso", () => {
    const html = renderForm();

    expect(html).not.toContain("PDF ou imagem");
    expect(html).not.toContain("MB");
    expect(html).not.toContain("comprimidas automaticamente");
    expect(html).not.toContain("conteúdo aparece uma vez só");
    expect(html).toContain("Todos contam como realizados");
    expect(html).toContain("sem repetir o texto");
  });

  it("edição preserva desvio antigo de tema e instrumento", () => {
    const html = renderForm({
      registro: mkRegistro({
        tema: "Desvio combinado com a dupla",
        ferramenta: "Instrumento adaptado",
      }),
      onSaved: () => {},
    });

    expect(html).toContain('value="Desvio combinado com a dupla"');
    expect(html).toContain('value="Instrumento adaptado"');
  });
});
