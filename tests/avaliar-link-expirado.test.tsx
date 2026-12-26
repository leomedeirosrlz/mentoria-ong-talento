// Link vencido: quem está logado na própria conta avalia pela página dele;
// sem sessão o cartão não muda nem ganha caminho pra dentro do app.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const getMe = vi.fn();
const porToken = vi.fn();
vi.mock("@/lib/demo/mode", () => ({ demoRole: async () => null }));
vi.mock("@/lib/queries", () => ({ getMe: () => getMe() }));
vi.mock("@/lib/queries-avaliacao", () => ({
  avaliacaoPorToken: () => porToken(),
  linkAvaliacaoMeta: async () => null,
  temMediaDpp: async () => false,
}));
vi.mock("@/components/avaliar-token-flow", () => ({
  AvaliarTokenFlow: () => <p>fluxo</p>,
}));
vi.mock("@/components/cabecalho-publico", () => ({
  CabecalhoPublico: () => null,
}));
vi.mock("@/components/site-footer", () => ({ SiteFooter: () => null }));

import AvaliarTokenPage from "@/app/avaliar/[token]/page";

async function tela(me: unknown, info: object) {
  getMe.mockResolvedValue(me);
  porToken.mockResolvedValue({
    kind: "ok",
    info: { status: "expirado", ...info },
  });
  return renderToStaticMarkup(
    await AvaliarTokenPage({
      params: Promise.resolve({ token: "a".repeat(32) }),
    })
  );
}

describe("link de avaliação expirado", () => {
  it("jovem logado vai pela própria página", async () => {
    const html = await tela({ role: "mentorado" }, { identidade: "ok" });
    expect(html).toContain("Avaliar pela minha página");
    expect(html).toContain('href="/jovem"');
  });

  it("sem login segue pedindo um novo link", async () => {
    const html = await tela(null, { identidade: "anon" });
    expect(html).toContain("Pedir um novo link");
    expect(html).not.toContain('href="/jovem"');
  });

  it("já respondida pela página não oferece avaliar de novo", async () => {
    const html = await tela(
      { role: "mentorado" },
      { identidade: "ok", respondida: true }
    );
    expect(html).toContain("fluxo");
  });
});
