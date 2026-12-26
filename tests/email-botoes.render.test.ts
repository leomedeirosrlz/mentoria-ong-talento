import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as templates from "@/lib/email-templates";
import { SITE_URL } from "@/lib/site";
import { linkRetrospectiva } from "@/lib/retrospectiva-aviso-email";

// Regra de todo e-mail: um botão que leva a uma rota que existe, prévia
// preenchida e nenhum "undefined"/"null" quando falta nome. Template novo sem
// exemplo aqui quebra o teste.

const APP = join(__dirname, "..", "src", "app");

function rotas(dir = APP, partes: string[] = []): RegExp[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return rotas(join(dir, e.name), [...partes, e.name]);
    if (!/^(page|route)\.tsx?$/.test(e.name)) return [];
    const caminho = partes
      .filter((p) => !p.startsWith("("))
      .map((p) => (p.startsWith("[") ? "[^/]+" : p))
      .join("/");
    return [new RegExp(`^/${caminho}$`)];
  });
}

const ROTAS = rotas();
const url = (p: string) => `${SITE_URL}${p}`;

type Nome = string;
const EXEMPLOS: Record<string, (n: Nome) => string[]> = {
  emailAviso: () => [templates.emailAviso({ titulo: "Aviso", corpo: "Texto", prioridade: "normal" })],
  emailMaterial: () => [
    templates.emailMaterial({ titulo: "Guia", descricao: null, tipoLabel: "Guia", ctaHref: url("/materiais") }),
    templates.emailMaterial({ titulo: "Guia", descricao: null, tipoLabel: "Guia", ctaHref: url("/jovem/materiais/documento/x") }),
  ],
  emailDocumentoAssinatura: (n) => [
    templates.emailDocumentoAssinatura({ docTitulo: "Termo", nomePessoa: n, primeiroNome: n, link: url("/assinar/abc") }),
  ],
  emailSenhaAlterada: () => [templates.emailSenhaAlterada({ email: "a@x.test" })],
  emailEmailAlterado: () => [templates.emailEmailAlterado({ antigo: "a@x.test", novo: "b@x.test" })],
  emailApoioJovem: (n) => [
    templates.emailApoioJovem({ jovemNome: n, encontroNumero: 0, estrelas: 1, comentario: null, duplaId: "d1" }),
    templates.emailApoioJovem({ jovemNome: n, encontroNumero: 2, estrelas: 1, comentario: "x", duplaId: "d1", chamadoHref: url("/chamados?c=1") }),
  ],
  emailInstrumentoJovem: (n) => [templates.emailInstrumentoJovem({ primeiroNome: n, instrumento: "PDM", link: url("/f/abc") })],
  emailInstrumentoRepasseMentor: (n) => [
    templates.emailInstrumentoRepasseMentor({ mentorNome: n, jovemNome: n, instrumento: "PDM", link: url("/f/abc") }),
  ],
  emailDesfechoJovem: (n) => [templates.emailDesfechoJovem({ primeiroNome: n, link: url("/f/abc") })],
  emailDesfechoRepasseMentor: (n) => [templates.emailDesfechoRepasseMentor({ mentorNome: n, jovemNome: n, link: url("/f/abc") })],
  emailConviteAcesso: (n) => [
    templates.emailConviteAcesso({ trilha: "jovem", primeiroNome: n, nome: n, papel: "", link: url("/auth/confirm?token_hash=h"), email: "a@x.test" }),
  ],
  emailChamadoUrgencia: (n) => [
    templates.emailChamadoUrgencia({ numero: "", assunto: "", categoria: "urgencia", autorNome: n, href: url("/chamados?c=1") }),
  ],
  emailChamadoAtualizacao: (n) => [
    templates.emailChamadoAtualizacao({ autorNome: n, texto: "Resposta", href: url("/jovem?c=1#apoio"), papel: "mentorado" }),
  ],
  emailRetrospectivaPronta: (n) =>
    (["jovem", "mentor"] as const).map((papel) =>
      templates.emailRetrospectivaPronta({ primeiroNome: n, papel, href: linkRetrospectiva(papel) }),
    ),
};

const NOMES_AUSENTES = ["", null as unknown as string, undefined as unknown as string];

describe("todo e-mail tem botão, prévia e texto inteiro", () => {
  it("há um exemplo para cada template", () => {
    const exportados = Object.keys(templates).filter((k) => /^email(?!Layout)/.test(k));
    expect(Object.keys(EXEMPLOS).sort()).toEqual(exportados.sort());
  });

  it.each(Object.keys(EXEMPLOS))("%s", (nome) => {
    for (const faltando of [...NOMES_AUSENTES, "Ana Souza"]) {
      for (const html of EXEMPLOS[nome](faltando)) {
        expect(html).not.toMatch(/\bundefined\b|\bnull\b/);
        // prévia: o primeiro bloco oculto, antes do enchimento
        const previa = html.match(/mso-hide:all;">([^<]*?)(?:&#847;)/)?.[1] ?? "";
        expect(previa.trim()).not.toBe("");
        expect(previa).not.toContain("Souza");

        const botoes = [...html.matchAll(/<a href="([^"]+)" target="_blank"/g)].map((m) => m[1]);
        expect(botoes).toHaveLength(1);
        const href = botoes[0].replace(/&amp;/g, "&");
        // contato e repasse saem do app: a ação é falar com alguém
        if (href === "mailto:mentoria@realiza.vc") continue;
        // no repasse o link que importa vai dentro da mensagem pronta
        const destino = href.startsWith("https://wa.me/?text=")
          ? new URL(href).searchParams.get("text")!.match(/https?:\/\/\S+$/)![0]
          : href;
        expect(destino.startsWith(SITE_URL)).toBe(true);
        const caminho = new URL(destino).pathname;
        expect(ROTAS.some((r) => r.test(caminho)), caminho).toBe(true);
      }
    }
  });
});
