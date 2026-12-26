import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AvaliacaoEncontroForm } from "@/components/avaliacao-encontro-form";
import { filaDeAvaliacao } from "@/lib/fila-avaliacao";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
  usePathname: () => "/jovem",
}));

describe("avaliar com menos passos", () => {
  it("a fila começa pelo encontro mais recente com o mentor", () => {
    const fila = filaDeAvaliacao([
      { id: "sessao", trilha: "especialista", realizado_em: "2026-12-21" },
      { id: "antigo", trilha: "dpp", realizado_em: "2026-12-01" },
      { id: "recente", trilha: "dpp", realizado_em: "2026-12-15" },
    ]);
    expect(fila.map((a) => a.id)).toEqual(["recente", "antigo", "sessao"]);
  });

  it("só a nota e a privacidade ficam à vista; o resto recolhido e montado", () => {
    const html = renderToStaticMarkup(
      <AvaliacaoEncontroForm encontroId="e1" trilha="dpp" />
    );
    const recolhido = html.slice(html.indexOf("<details"), html.indexOf("</details>"));
    expect(html).toContain("<details");
    expect(html).not.toMatch(/<details[^>]* open/);
    for (const campo of ["sentimento", "avancei", "temas", "comentario"]) {
      expect(recolhido).toContain(`name="${campo}"`);
    }
    expect(recolhido).not.toContain('name="estrelas"');
    expect(recolhido).not.toContain('name="visivel_mentor"');
    expect(html.indexOf("Suas respostas ficam entre você")).toBeLessThan(
      html.indexOf("<details")
    );
  });
});
