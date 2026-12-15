// @vitest-environment jsdom

import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: ({ alt, src, className }: { alt: string; src: string; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} src={src} className={className} />
  ),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const auth = vi.hoisted(() => ({
  signInWithOAuth: vi.fn(),
  signInWithPassword: vi.fn(),
  signInWithOtp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
  setSession: vi.fn(),
  getUser: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChange: vi.fn(() => ({
    data: { subscription: { unsubscribe: vi.fn() } },
  })),
}));

vi.mock("@/lib/supabase/client", () => ({
  createAuthClient: () => ({ auth }),
  createOtpClient: () => ({ auth }),
}));

function Passthrough({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}
function tag(Tag: "div" | "span" | "img") {
  return function MotionTag({
    children,
    ...props
  }: Record<string, unknown> & { children?: ReactNode }) {
    const rest = { ...props };
    delete rest.initial;
    delete rest.animate;
    delete rest.exit;
    delete rest.transition;
    delete rest.layoutId;
    return <Tag {...rest}>{children}</Tag>;
  };
}
vi.mock("motion/react", () => ({
  AnimatePresence: Passthrough,
  motion: { div: tag("div"), span: tag("span"), img: tag("img") },
  useReducedMotion: () => true,
}));

import TermosPage, { metadata as termosMetadata } from "@/app/termos/page";
import { SiteFooter } from "@/components/site-footer";
import { LoginForm } from "@/app/login/login-form";
import {
  ANEXO_I_TITULO,
  AUTORIZACAO_TITULO,
  CIVIS_EM_BRANCO,
  CLAUSULAS_AUTORIZACAO,
  MENTORANDO_TITULO,
  TERMO_TITULO,
  preambuloMentorando,
  preambuloTermo,
} from "@/lib/documentos/texto";
import { montar } from "./dom";

describe("Página /termos", () => {
  it("define metadata e OG canônicos próprios", () => {
    expect(termosMetadata.title).toBe("Termos de Uso");
    expect(termosMetadata.alternates).toEqual({ canonical: "/termos" });
    expect(termosMetadata.openGraph).toMatchObject({ url: "/termos" });
  });

  it("renderiza os termos oficiais sem campos em branco de formulário", () => {
    const { alvo, desmontar } = montar(<TermosPage />);

    const h1 = alvo.querySelector("h1");
    expect(h1?.textContent).toBe("Termos de Uso");
    expect(alvo.textContent).toContain(MENTORANDO_TITULO);
    expect(alvo.textContent).toContain(TERMO_TITULO);
    expect(alvo.textContent).toContain(ANEXO_I_TITULO);
    expect(alvo.textContent).not.toContain("___");

    expect(alvo.querySelector('a[href="/privacidade"]')?.className).toContain("min-h-11");
    expect(alvo.querySelector('a[href="/termos"]')).not.toBeNull();
    expect(alvo.querySelector('a[href="mailto:mentoria@realiza.vc"]')?.className).toContain("min-h-11");
    desmontar();
  });

  it("mantém paridade com os preâmbulos oficiais e omite o rascunho de autorização", () => {
    const { alvo, desmontar } = montar(<TermosPage />);
    const texto = alvo.textContent ?? "";

    const preMentorando = preambuloMentorando(CIVIS_EM_BRANCO);
    const preVoluntario = preambuloTermo(CIVIS_EM_BRANCO);
    expect(texto).toContain(preMentorando[0]);
    expect(texto).toContain(preMentorando[2]);
    expect(texto).toContain(preVoluntario[0]);
    const resolucaoVoluntario = preVoluntario[1].slice(preVoluntario[1].indexOf("RESOLVEM FIRMAR"));
    expect(texto).toContain(resolucaoVoluntario);

    expect(texto).not.toContain(AUTORIZACAO_TITULO);
    for (const [titulo, paragrafos] of CLAUSULAS_AUTORIZACAO) {
      expect(texto).not.toContain(titulo);
      for (const p of paragrafos) expect(texto).not.toContain(p);
    }
    desmontar();
  });
});

describe("SiteFooter — links de Termos e Privacidade", () => {
  it.each(["light", "ink"] as const)("exibe Termos de uso e Privacidade e LGPD no tom %s com alvo >= 44px", (tone) => {
    const { alvo, desmontar } = montar(<SiteFooter tone={tone} />);

    const termosLink = alvo.querySelector<HTMLAnchorElement>('a[href="/termos"]');
    const privacidadeLink = alvo.querySelector<HTMLAnchorElement>('a[href="/privacidade"]');

    expect(termosLink?.textContent).toBe("Termos de uso");
    expect(privacidadeLink?.textContent).toBe("Privacidade e LGPD");
    expect(termosLink?.className).toContain("min-h-11");
    expect(privacidadeLink?.className).toContain("min-h-11");
    desmontar();
  });
  it("não usa separadores soltos no flex-wrap e omite links legais quando linksLegais=false", () => {
    const padrao = montar(<SiteFooter tone="light" />);
    const pontosPadrao = [...padrao.alvo.querySelectorAll("span")].filter(
      (s) => s.textContent?.trim() === "·"
    );
    expect(pontosPadrao).toHaveLength(0);
    padrao.desmontar();

    const compacto = montar(<SiteFooter tone="light" linksLegais={false} />);
    expect(compacto.alvo.querySelector('a[href="/termos"]')).toBeNull();
    expect(compacto.alvo.querySelector('a[href="/privacidade"]')).toBeNull();
    const mailto = compacto.alvo.querySelector<HTMLAnchorElement>('a[href="mailto:mentoria@realiza.vc"]');
    expect(mailto?.textContent).toBe("mentoria@realiza.vc");
    expect(mailto?.className).toContain("min-h-11");
    expect(compacto.alvo.textContent).toContain("Realiza.vc · Programa de Mentoria Social");
    compacto.desmontar();
  });
});

describe("Rodapé do LoginForm — aviso legal", () => {
  it("exibe o aviso de concordância com exatamente 1 par de links legais e rodapé compacto", () => {
    const { alvo, desmontar } = montar(<LoginForm />);

    expect(alvo.textContent).toContain(
      "Ao continuar, você concorda com os Termos de Uso e a Política de Privacidade."
    );
    const linksTermos = [...alvo.querySelectorAll<HTMLAnchorElement>('a[href="/termos"]')];
    const linksPrivacidade = [...alvo.querySelectorAll<HTMLAnchorElement>('a[href="/privacidade"]')];

    expect(linksTermos).toHaveLength(1);
    expect(linksPrivacidade).toHaveLength(1);
    expect(linksTermos[0]?.textContent).toBe("Termos de Uso");
    expect(linksTermos[0]?.className).toContain("min-h-11");
    expect(linksPrivacidade[0]?.textContent).toBe("Política de Privacidade");
    expect(linksPrivacidade[0]?.className).toContain("min-h-11");

    const footer = alvo.querySelector("footer");
    expect(footer).not.toBeNull();
    expect(footer?.querySelector('a[href="/termos"]')).toBeNull();
    expect(footer?.querySelector('a[href="/privacidade"]')).toBeNull();
    expect(footer?.querySelector('a[href="mailto:mentoria@realiza.vc"]')?.className).toContain("min-h-11");
    expect(footer?.textContent).toContain("Realiza.vc · Programa de Mentoria Social");
    desmontar();
  });
});
