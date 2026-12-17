import { afterEach, describe, expect, it, vi } from "vitest";
import {
  avisarRetrospectivaPublicada,
  linkRetrospectiva,
  planejarAvisoRetrospectiva,
  primeiroNomeDe,
} from "@/lib/retrospectiva-aviso-email";
import { emailRetrospectivaPronta } from "@/lib/email-templates";

const GER = "ger-2";

describe("planejarAvisoRetrospectiva", () => {
  const base = {
    geracaoId: GER,
    papel: "jovem",
    publicadasDaEdicao: [GER],
    perfil: { nome: "Ana Souza", nome_social: null, ativo: true },
    email: "ana@exemplo.com",
  };

  it("primeira publicada da edição: envia pra pessoa com o primeiro nome", () => {
    const plano = planejarAvisoRetrospectiva(base);
    expect(plano.enviar).toBe(true);
    if (!plano.enviar) return;
    expect(plano.para).toBe("ana@exemplo.com");
    expect(plano.assunto).toBe("Sua retrospectiva está pronta");
    expect(plano.html).toContain("Oi, Ana!");
    expect(plano.html).not.toContain("Souza");
  });

  it("correção publicada depois (versão nova da mesma edição) não avisa de novo", () => {
    const plano = planejarAvisoRetrospectiva({
      ...base,
      publicadasDaEdicao: ["ger-1", GER],
    });
    expect(plano).toEqual({ enviar: false, aviso: { status: "ja_avisado" } });
  });

  it("sem e-mail, inativa ou sem perfil: não envia", () => {
    expect(planejarAvisoRetrospectiva({ ...base, email: "  " })).toEqual({
      enviar: false,
      aviso: { status: "sem_email" },
    });
    expect(
      planejarAvisoRetrospectiva({ ...base, perfil: { ...base.perfil, ativo: false } }),
    ).toEqual({ enviar: false, aviso: { status: "inativo" } });
    expect(planejarAvisoRetrospectiva({ ...base, perfil: null })).toEqual({
      enviar: false,
      aviso: { status: "inativo" },
    });
  });

  it("papel fora de jovem/mentor nunca vira e-mail", () => {
    const plano = planejarAvisoRetrospectiva({ ...base, papel: "coordenacao" });
    expect(plano.enviar).toBe(false);
  });

  it("nome social vem antes do nome de registro", () => {
    expect(primeiroNomeDe({ nome: "João Silva", nome_social: "Jo Lima" })).toBe("Jo");
    expect(primeiroNomeDe({ nome: null, nome_social: null })).toBe("");
  });

  it("cada papel cai na superfície em que lê a edição", () => {
    expect(linkRetrospectiva("jovem")).toMatch(
      /\/jovem\/materiais\?retrospectiva=stories&edicao=agregada$/,
    );
    expect(linkRetrospectiva("mentor")).toMatch(/\/minha-retrospectiva$/);
  });
});

describe("emailRetrospectivaPronta", () => {
  it("capa em stories, capítulos do papel, CTA e nada além do primeiro nome", () => {
    const html = emailRetrospectivaPronta({
      primeiroNome: "<Bia>",
      papel: "mentor",
      href: "https://app.exemplo/minha-retrospectiva?a=1&b=2",
    });
    expect(html).toContain("&lt;Bia&gt;");
    expect(html).not.toContain("<Bia>");
    expect(html).toContain("As suas duplas");
    expect(html).not.toContain("Os encontros");
    expect(html).toContain("Ver minha retrospectiva");
    expect(html).toContain("minha-retrospectiva?a=1&amp;b=2");
    expect(html).toContain("#ffd531"); // capa amarela da marca
    expect(html).toContain("Mitr");
    // copy sem travessão
    expect(html).not.toMatch(/[—–]/);
  });

  it("sem nome a saudação continua inteira", () => {
    const html = emailRetrospectivaPronta({ primeiroNome: " ", papel: "jovem", href: "https://x" });
    expect(html).toContain("Oi!");
    expect(html).toContain("A sua<br>retrospectiva");
    expect(html).toContain("O seu crescimento");
  });
});

/** Client falso: cada .from(tabela) devolve um builder encadeável que
 *  resolve com a resposta configurada para aquela tabela e chamada. */
function supabaseFalso(respostas: Record<string, unknown[]>) {
  const contagem: Record<string, number> = {};
  const from = vi.fn((tabela: string) => {
    const i = contagem[tabela] ?? 0;
    contagem[tabela] = i + 1;
    const resposta = respostas[tabela]?.[i] ?? { data: null, error: null };
    const builder: Record<string, unknown> = {};
    for (const m of ["select", "eq", "in", "order", "limit"]) {
      builder[m] = () => builder;
    }
    builder.maybeSingle = async () => resposta;
    builder.then = (ok: (v: unknown) => unknown, err?: (e: unknown) => unknown) =>
      Promise.resolve(resposta).then(ok, err);
    return builder;
  });
  return { from } as unknown as Parameters<typeof avisarRetrospectivaPublicada>[0];
}

const geracaoPublicada = {
  data: {
    id: GER,
    leitor_profile_id: "p-1",
    papel_leitura: "jovem",
    edicao_key: "turma-2026",
    estado: "publicada",
  },
  error: null,
};

describe("avisarRetrospectivaPublicada", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("primeira publicada: um envelope só, pro e-mail da pessoa", async () => {
    const enviar = vi.fn(async () => ({ enviados: 1, falhas: [] }));
    const supabase = supabaseFalso({
      retrospectiva_versoes_coordenacao: [geracaoPublicada, { data: [{ id: GER }], error: null }],
      profiles: [{ data: { nome: "Ana", nome_social: null, ativo: true }, error: null }],
      profiles_contato: [{ data: { email: "ana@exemplo.com" }, error: null }],
    });
    await expect(avisarRetrospectivaPublicada(supabase, GER, enviar)).resolves.toEqual({
      status: "enviado",
    });
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(enviar).toHaveBeenCalledWith(
      expect.objectContaining({ para: ["ana@exemplo.com"], assunto: "Sua retrospectiva está pronta" }),
    );
  });

  it("chave desligada não busca o resto nem chama o provedor", async () => {
    const enviar = vi.fn();
    const supabase = supabaseFalso({
      retrospectiva_email_config: [{ data: { enviar_emails: false }, error: null }],
    });
    await expect(avisarRetrospectivaPublicada(supabase, GER, enviar)).resolves.toEqual({
      status: "desligado",
    });
    expect(enviar).not.toHaveBeenCalled();
  });

  it("chave ligada explícita mantém o envio; row ausente é ligado", async () => {
    const enviar = vi.fn(async () => ({ enviados: 1, falhas: [] }));
    const supabase = supabaseFalso({
      retrospectiva_email_config: [{ data: { enviar_emails: true }, error: null }],
      retrospectiva_versoes_coordenacao: [geracaoPublicada, { data: [{ id: GER }], error: null }],
      profiles: [{ data: { nome: "Ana", ativo: true }, error: null }],
      profiles_contato: [{ data: { email: "ana@exemplo.com" }, error: null }],
    });
    await expect(avisarRetrospectivaPublicada(supabase, GER, enviar)).resolves.toEqual({
      status: "enviado",
    });
    expect(enviar).toHaveBeenCalledTimes(1);

    const enviarAusente = vi.fn(async () => ({ enviados: 1, falhas: [] }));
    const supabaseAusente = supabaseFalso({
      retrospectiva_versoes_coordenacao: [geracaoPublicada, { data: [{ id: GER }], error: null }],
      profiles: [{ data: { nome: "Ana", ativo: true }, error: null }],
      profiles_contato: [{ data: { email: "ana@exemplo.com" }, error: null }],
    });
    await expect(
      avisarRetrospectivaPublicada(supabaseAusente, GER, enviarAusente),
    ).resolves.toEqual({ status: "enviado" });
    expect(enviarAusente).toHaveBeenCalledTimes(1);
  });

  it("erro ao ler a config não envia e devolve falha (fail-safe)", async () => {
    const enviar = vi.fn();
    const supabase = supabaseFalso({
      retrospectiva_email_config: [{ data: null, error: { message: "rls" } }],
    });
    await expect(avisarRetrospectivaPublicada(supabase, GER, enviar)).resolves.toEqual({
      status: "falhou",
      motivo: "configuração de e-mail indisponível",
    });
    expect(enviar).not.toHaveBeenCalled();
  });

  it("republicação da mesma edição não envia", async () => {
    const enviar = vi.fn();
    const supabase = supabaseFalso({
      retrospectiva_versoes_coordenacao: [
        geracaoPublicada,
        { data: [{ id: "ger-1" }, { id: GER }], error: null },
      ],
      profiles: [{ data: { nome: "Ana", ativo: true }, error: null }],
      profiles_contato: [{ data: { email: "ana@exemplo.com" }, error: null }],
    });
    await expect(avisarRetrospectivaPublicada(supabase, GER, enviar)).resolves.toEqual({
      status: "ja_avisado",
    });
    expect(enviar).not.toHaveBeenCalled();
  });

  it("histórico de publicações indisponível: não arrisca e-mail repetido", async () => {
    const enviar = vi.fn();
    const supabase = supabaseFalso({
      retrospectiva_versoes_coordenacao: [geracaoPublicada, { data: null, error: { message: "x" } }],
      profiles: [{ data: { nome: "Ana", ativo: true }, error: null }],
      profiles_contato: [{ data: { email: "ana@exemplo.com" }, error: null }],
    });
    const aviso = await avisarRetrospectivaPublicada(supabase, GER, enviar);
    expect(aviso.status).toBe("falhou");
    expect(enviar).not.toHaveBeenCalled();
  });

  it("edição que não está publicada nunca vira e-mail", async () => {
    const enviar = vi.fn();
    const supabase = supabaseFalso({
      retrospectiva_versoes_coordenacao: [
        { data: { ...geracaoPublicada.data, estado: "revisada" }, error: null },
      ],
    });
    const aviso = await avisarRetrospectivaPublicada(supabase, GER, enviar);
    expect(aviso.status).toBe("falhou");
    expect(enviar).not.toHaveBeenCalled();
  });

  it("sem RESEND_API_KEY o envio real não tenta nada e devolve falha", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const supabase = supabaseFalso({
      retrospectiva_versoes_coordenacao: [geracaoPublicada, { data: [{ id: GER }], error: null }],
      profiles: [{ data: { nome: "Ana", ativo: true }, error: null }],
      profiles_contato: [{ data: { email: "ana@exemplo.com" }, error: null }],
    });
    await expect(avisarRetrospectivaPublicada(supabase, GER)).resolves.toEqual({
      status: "falhou",
      motivo: "E-mail não configurado no servidor.",
    });
  });
});
