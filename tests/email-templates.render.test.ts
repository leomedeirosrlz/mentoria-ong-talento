import { describe, it, expect } from "vitest";
import { writeFileSync } from "node:fs";
import {
  emailAviso,
  emailConviteAcesso,
  emailMaterial,
  emailDocumentoAssinatura,
  emailSenhaAlterada,
  emailEmailAlterado,
  emailRetrospectivaPronta,
} from "@/lib/email-templates";

// EMAIL_PREVIEW=1 pnpm vitest run … → grava os HTMLs em /tmp pra olhar no browser
const dump = (nome: string, html: string) => {
  if (process.env.EMAIL_PREVIEW) writeFileSync(`/tmp/${nome}.html`, html);
};

describe("templates de e-mail", () => {
  it("aviso urgente: eyebrow, banner, preheader e faixa de prioridade", () => {
    const html = emailAviso({
      titulo: "Semana 6 — encontros",
      corpo: "Lembrem de registrar <até> sexta.",
      prioridade: "urgente",
    });
    dump("email-aviso", html);
    expect(html).toContain("Aviso da coordenação");
    expect(html).toContain("mso-hide:all");
    expect(html).toContain(">Urgente<"); // faixa de prioridade
    expect(html).toContain("&lt;até&gt;"); // corpo escapado
    expect(html).not.toContain("<até>");
    // casca nova: header ink com logo branco (bucket público) + linha lime
    expect(html).toContain("email-assets/logo-realiza-branco.png");
    expect(html).toContain('bgcolor="#323232"'); // header/rodapé ink
    expect(html).toContain("height:3px");
    expect(html).toContain("Equipe Realiza.vc");
  });

  it("material: card com chip do tipo", () => {
    const html = emailMaterial({
      titulo: "Guia do encontro 6",
      descricao: "Leiam antes do encontro.",
      tipoLabel: "Guia",
      ctaHref: "https://realizavc.vercel.app/materiais",
    });
    dump("email-material", html);
    expect(html).toContain("Materiais de apoio");
    expect(html).toContain("Abrir o material");
  });

  it("documento: link pessoal escapado no rodapé", () => {
    const html = emailDocumentoAssinatura({
      docTitulo: "Termo de Voluntariado",
      primeiroNome: "Ana",
      link: "https://realizavc.vercel.app/assinar/abc?x=1&y=2",
    });
    dump("email-documento", html);
    expect(html).toContain("Documento para assinar");
    expect(html).toContain("abc?x=1&amp;y=2");
  });

  it("senha alterada: copy de segurança e CTA pro perfil", () => {
    const html = emailSenhaAlterada({ email: "ana@exemplo.com" });
    dump("email-senha", html);
    expect(html).toContain("Sua senha foi alterada");
    expect(html).toContain("ana@exemplo.com");
    expect(html).toContain("Entrar na minha conta");
    expect(html).toContain("/login?next=%2Fperfil&amp;e=ana%40exemplo.com");
  });

  it("e-mail alterado: vai pro endereço antigo e cita os dois", () => {
    const html = emailEmailAlterado({
      antigo: "velho@exemplo.com",
      novo: "novo@exemplo.com",
    });
    dump("email-troca", html);
    expect(html).toContain("Seu e-mail de acesso mudou");
    expect(html).toContain("velho@exemplo.com");
    expect(html).toContain("novo@exemplo.com");
    expect(html).toContain("coordenação");
  });

  it("convite staff: boas-vindas, identidade da conta e link pessoal", () => {
    const link = "https://app.test/auth/confirm?token_hash=h1&type=invite";
    const html = emailConviteAcesso({
      trilha: "staff",
      primeiroNome: "Marina",
      nome: "Marina Duarte",
      papel: "Mentor DPP",
      link,
      email: "marina@exemplo.org",
    });
    dump("email-convite-staff", html);
    expect(html).toContain("Boas-vindas");
    expect(html).toContain("Oi, Marina!");
    expect(html).toContain("sua dupla");
    expect(html).toContain("Entrar na Mentoria Social");
    expect(html).toContain("token_hash=h1&amp;type=invite");
    expect(html).toContain("cerca de 1 hora");
    // REALIZA-35: o e-mail diz de quem é a conta que o link abre —
    // /auth/confirm não mostra identidade antes do verifyOtp
    expect(html).toContain("<strong>Marina Duarte</strong>, Mentor DPP");
    expect(html).toContain("no e-mail marina@exemplo.org");
    // link expirado cai no /login com o endereço preenchido
    expect(html).toContain("/login?e=marina%40exemplo.org");
    expect(html).not.toContain("sua turma");
  });

  it("convite jovem: tagline de jornada com turma e instrumentos", () => {
    const html = emailConviteAcesso({
      trilha: "jovem",
      primeiroNome: "Bia",
      nome: "Ana Beatriz Silva",
      papel: "Mentorado",
      link: "https://app.test/auth/confirm?token_hash=h2&type=magiclink",
      email: "bia@exemplo.org",
    });
    dump("email-convite-jovem", html);
    expect(html).toContain("Sua jornada de mentoria");
    expect(html).toContain("Oi, Bia!");
    expect(html).toContain("sua turma");
    expect(html).toContain("instrumentos");
    expect(html).toContain("Entrar na Mentoria Social");
    expect(html).toContain("<strong>Ana Beatriz Silva</strong>, Mentorado");
    expect(html).not.toContain("sua dupla");
    expect(html).not.toContain("—"); // sem travessão na copy visível
  });

  it("retrospectiva pronta: capa em stories, chips do papel e CTA", () => {
    for (const papel of ["jovem", "mentor"] as const) {
      const html = emailRetrospectivaPronta({
        primeiroNome: "Bia",
        papel,
        href: `https://app.test/${papel === "jovem" ? "jovem/materiais" : "minha-retrospectiva"}`,
      });
      dump(`email-retrospectiva-${papel}`, html);
      expect(html).toContain("Retrospectiva da mentoria");
      expect(html).toContain("Bia, a sua<br>retrospectiva");
      expect(html).toContain("Ver minha retrospectiva");
      expect(html).not.toContain("—");
    }
  });
});
