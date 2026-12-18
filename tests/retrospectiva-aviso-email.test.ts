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

type Client = Parameters<typeof avisarRetrospectivaPublicada>[0];
type Insercao = { tabela: string; row: Record<string, unknown> };

/** Client falso: cada .from(tabela) devolve um builder encadeável que
 *  resolve com a resposta configurada para aquela tabela e chamada.
 *  Selects/maybeSingle e inserts têm contadores separados; inserts ficam
 *  registrados para conferir a row de emails_enviados. */
function supabaseFalso(
  respostas: Record<string, unknown[]>,
  insercoes: Record<string, unknown[]> = {},
) {
  const contagem: Record<string, number> = {};
  const contagemInsert: Record<string, number> = {};
  const inserts: Insercao[] = [];
  const from = vi.fn((tabela: string) => {
    const builder: Record<string, unknown> = {};
    for (const m of ["select", "eq", "in", "order", "limit", "gt"]) {
      builder[m] = () => builder;
    }
    builder.maybeSingle = async () => {
      const i = contagem[tabela] ?? 0;
      contagem[tabela] = i + 1;
      return respostas[tabela]?.[i] ?? { data: null, error: null };
    };
    builder.insert = async (row: Record<string, unknown>) => {
      inserts.push({ tabela, row });
      const i = contagemInsert[tabela] ?? 0;
      contagemInsert[tabela] = i + 1;
      const r = insercoes[tabela]?.[i] ?? { data: null, error: null };
      if (r instanceof Error) throw r;
      return r;
    };
    builder.then = (ok: (v: unknown) => unknown, err?: (e: unknown) => unknown) => {
      const i = contagem[tabela] ?? 0;
      contagem[tabela] = i + 1;
      const resposta = respostas[tabela]?.[i] ?? { data: null, error: null };
      return Promise.resolve(resposta).then(ok, err);
    };
    return builder;
  });
  return { client: { from } as unknown as Client, from, inserts };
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

function respostasEnvio(extra: Record<string, unknown[]> = {}) {
  return {
    retrospectiva_versoes_coordenacao: [geracaoPublicada, { data: [{ id: GER }], error: null }],
    profiles: [{ data: { nome: "Ana", nome_social: null, ativo: true }, error: null }],
    profiles_contato: [{ data: { email: "ana@exemplo.com" }, error: null }],
    ...extra,
  };
}

describe("avisarRetrospectivaPublicada", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("primeira publicada: um envelope só, pro e-mail da pessoa, e uma row no log", async () => {
    const enviar = vi.fn(async () => ({ enviados: 1, falhas: [] }));
    const { client, inserts } = supabaseFalso(respostasEnvio());
    await expect(
      avisarRetrospectivaPublicada(client, GER, { enviar, autorId: "coord-1" }),
    ).resolves.toEqual({ status: "enviado", log: { ok: true } });
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(enviar).toHaveBeenCalledWith(
      expect.objectContaining({ para: ["ana@exemplo.com"], assunto: "Sua retrospectiva está pronta" }),
    );
    expect(inserts).toEqual([
      {
        tabela: "emails_enviados",
        row: {
          autor_id: "coord-1",
          tipo: "retrospectiva",
          ref_id: GER,
          assunto: "Sua retrospectiva está pronta",
          audiencia: ["mentorado"],
          destinatarios: 1,
          enviados: 1,
          falhas: [],
        },
      },
    ]);
    expect(JSON.stringify(inserts[0].row)).not.toContain("ana@exemplo.com");
  });

  it("mentor também grava o log, com audiência mentor", async () => {
    const enviar = vi.fn(async () => ({ enviados: 1, falhas: [] }));
    const { client, inserts } = supabaseFalso({
      retrospectiva_versoes_coordenacao: [
        {
          data: { ...geracaoPublicada.data, papel_leitura: "mentor" },
          error: null,
        },
        { data: [{ id: GER }], error: null },
      ],
      profiles: [{ data: { nome: "Bia", ativo: true }, error: null }],
      profiles_contato: [{ data: { email: "bia@exemplo.com" }, error: null }],
    });
    await expect(avisarRetrospectivaPublicada(client, GER, { enviar })).resolves.toEqual({
      status: "enviado",
      log: { ok: true },
    });
    expect(inserts).toHaveLength(1);
    expect(inserts[0].row).toMatchObject({ audiencia: ["mentor"], autor_id: null });
  });

  it("chave desligada não busca o resto nem chama o provedor nem grava log", async () => {
    const enviar = vi.fn();
    const { client, from, inserts } = supabaseFalso({
      retrospectiva_email_config: [{ data: { enviar_emails: false }, error: null }],
    });
    await expect(avisarRetrospectivaPublicada(client, GER, { enviar })).resolves.toEqual({
      status: "desligado",
    });
    expect(enviar).not.toHaveBeenCalled();
    expect(inserts).toHaveLength(0);
    expect(from.mock.calls).toEqual([["retrospectiva_email_config"]]);
  });

  it("chave ligada explícita mantém o envio; row ausente é ligado", async () => {
    const enviar = vi.fn(async () => ({ enviados: 1, falhas: [] }));
    const ligado = supabaseFalso(
      respostasEnvio({ retrospectiva_email_config: [{ data: { enviar_emails: true }, error: null }] }),
    );
    await expect(
      avisarRetrospectivaPublicada(ligado.client, GER, { enviar }),
    ).resolves.toEqual({ status: "enviado", log: { ok: true } });
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(ligado.inserts).toHaveLength(1);

    const enviarAusente = vi.fn(async () => ({ enviados: 1, falhas: [] }));
    const ausente = supabaseFalso(respostasEnvio());
    await expect(
      avisarRetrospectivaPublicada(ausente.client, GER, { enviar: enviarAusente }),
    ).resolves.toEqual({ status: "enviado", log: { ok: true } });
    expect(enviarAusente).toHaveBeenCalledTimes(1);
    expect(ausente.inserts).toHaveLength(1);
  });

  it("erro ao ler a config não envia nem grava log (fail-safe)", async () => {
    const enviar = vi.fn();
    const { client, from, inserts } = supabaseFalso({
      retrospectiva_email_config: [{ data: null, error: { message: "rls" } }],
    });
    await expect(avisarRetrospectivaPublicada(client, GER, { enviar })).resolves.toEqual({
      status: "falhou",
      motivo: "configuração de e-mail indisponível",
    });
    expect(enviar).not.toHaveBeenCalled();
    expect(inserts).toHaveLength(0);
    expect(from.mock.calls).toEqual([["retrospectiva_email_config"]]);
  });

  it("republicação da mesma edição não envia nem grava log", async () => {
    const enviar = vi.fn();
    const { client, inserts } = supabaseFalso({
      retrospectiva_versoes_coordenacao: [
        geracaoPublicada,
        { data: [{ id: "ger-1" }, { id: GER }], error: null },
      ],
      profiles: [{ data: { nome: "Ana", ativo: true }, error: null }],
      profiles_contato: [{ data: { email: "ana@exemplo.com" }, error: null }],
    });
    await expect(avisarRetrospectivaPublicada(client, GER, { enviar })).resolves.toEqual({
      status: "ja_avisado",
    });
    expect(enviar).not.toHaveBeenCalled();
    expect(inserts).toHaveLength(0);
  });

  it("log existente para a mesma geração não reenvia nem duplica a row", async () => {
    const enviar = vi.fn();
    const { client, inserts } = supabaseFalso(
      respostasEnvio({ emails_enviados: [{ data: { id: "log-1" }, error: null }] }),
    );
    await expect(avisarRetrospectivaPublicada(client, GER, { enviar })).resolves.toEqual({
      status: "ja_avisado",
    });
    expect(enviar).not.toHaveBeenCalled();
    expect(inserts).toHaveLength(0);
  });

  it("erro ao consultar o log não envia (fail-safe)", async () => {
    const enviar = vi.fn();
    const { client, inserts } = supabaseFalso(
      respostasEnvio({ emails_enviados: [{ data: null, error: { message: "rls" } }] }),
    );
    await expect(avisarRetrospectivaPublicada(client, GER, { enviar })).resolves.toEqual({
      status: "falhou",
      motivo: "histórico de envios indisponível",
    });
    expect(enviar).not.toHaveBeenCalled();
    expect(inserts).toHaveLength(0);
  });

  it("histórico de publicações indisponível: não arrisca e-mail repetido", async () => {
    const enviar = vi.fn();
    const { client, inserts } = supabaseFalso({
      retrospectiva_versoes_coordenacao: [geracaoPublicada, { data: null, error: { message: "x" } }],
      profiles: [{ data: { nome: "Ana", ativo: true }, error: null }],
      profiles_contato: [{ data: { email: "ana@exemplo.com" }, error: null }],
    });
    const aviso = await avisarRetrospectivaPublicada(client, GER, { enviar });
    expect(aviso.status).toBe("falhou");
    expect(enviar).not.toHaveBeenCalled();
    expect(inserts).toHaveLength(0);
  });

  it("edição que não está publicada nunca vira e-mail nem log", async () => {
    const enviar = vi.fn();
    const { client, inserts } = supabaseFalso({
      retrospectiva_versoes_coordenacao: [
        { data: { ...geracaoPublicada.data, estado: "revisada" }, error: null },
      ],
    });
    const aviso = await avisarRetrospectivaPublicada(client, GER, { enviar });
    expect(aviso.status).toBe("falhou");
    expect(enviar).not.toHaveBeenCalled();
    expect(inserts).toHaveLength(0);
  });

  it("provedor recusou o envio: devolve falha e não grava log", async () => {
    const enviar = vi.fn(async () => ({ enviados: 0, falhas: ["ana@exemplo.com"] }));
    const { client, inserts } = supabaseFalso(respostasEnvio());
    await expect(avisarRetrospectivaPublicada(client, GER, { enviar })).resolves.toEqual({
      status: "falhou",
      motivo: "o provedor recusou o envio",
    });
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(inserts).toHaveLength(0);
  });

  it("falha ao gravar o log não desfaz o envio e devolve estado estruturado", async () => {
    const enviar = vi.fn(async () => ({ enviados: 1, falhas: [] }));
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    const { client, inserts } = supabaseFalso(respostasEnvio(), {
      emails_enviados: [{ error: { message: "permission denied" } }],
    });
    await expect(avisarRetrospectivaPublicada(client, GER, { enviar })).resolves.toEqual({
      status: "enviado",
      log: { ok: false, motivo: "permission denied" },
    });
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(inserts).toHaveLength(1);
    expect(erro).toHaveBeenCalled();
    erro.mockRestore();
  });

  it("exceção ao gravar o log também não vira falha de envio", async () => {
    const enviar = vi.fn(async () => ({ enviados: 1, falhas: [] }));
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    const { client, inserts } = supabaseFalso(respostasEnvio(), {
      emails_enviados: [new Error("rede caiu")],
    });
    await expect(avisarRetrospectivaPublicada(client, GER, { enviar })).resolves.toEqual({
      status: "enviado",
      log: { ok: false, motivo: "rede caiu" },
    });
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(inserts).toHaveLength(1);
    expect(erro).toHaveBeenCalled();
    erro.mockRestore();
  });

  it("sem RESEND_API_KEY o envio real não tenta nada, devolve falha e não grava log", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const { client, inserts } = supabaseFalso(respostasEnvio());
    await expect(avisarRetrospectivaPublicada(client, GER)).resolves.toEqual({
      status: "falhou",
      motivo: "E-mail não configurado no servidor.",
    });
    expect(inserts).toHaveLength(0);
  });
});
