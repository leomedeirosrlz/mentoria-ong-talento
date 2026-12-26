// Rota /api/ia/chat — o transporte inteiro é mockado na fronteira:
// createClient (sessão cookie), contextoELimiteIa (identidade + limite numa
// RPC só), o
// provider (stream + fallback JSON) e executarTool. O que se prova aqui é
// o CONTRATO da rota, não o que cada dependência faz:
//   · todo gate responde JSON ANTES do stream abrir — depois do primeiro
//     byte, status e header já foram (o e2e lê esse contrato);
//   · o body é .strict() (regressão REALIZA-283: campos de UI nas
//     mensagens derrubavam o parse — hoje montarEnvioChat limpa no
//     cliente, mas o servidor segue rejeitando sujeira);
//   · aberto o stream, o primeiro byte é o comentário ": ok" (vence o
//     buffer de 1KB do Safari) e tudo vira evento data: {type}.
// prompts.ts fica real de propósito — é puro e prova o system prompt no
// lugar certo do histórico.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/ia/chat/route";
import type { MsgChat } from "@/lib/ia/provider";
import { limparCacheIaConfig } from "@/lib/ia/config";
import { limparCacheGuias } from "@/lib/ia/guias";

const m = vi.hoisted(() => ({
  getClaims: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  contextoELimiteIa: vi.fn(),
  providerConfigurado: vi.fn(),
  chamarModelo: vi.fn(),
  chamarModeloStream: vi.fn(),
  executarTool: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getClaims: m.getClaims },
    rpc: m.rpc,
    from: m.from,
  })),
}));
vi.mock("@/lib/ia/rate-limit", () => ({
  contextoELimiteIa: m.contextoELimiteIa,
}));
vi.mock("@/lib/ia/provider", () => ({
  providerConfigurado: m.providerConfigurado,
  chamarModelo: m.chamarModelo,
  chamarModeloStream: m.chamarModeloStream,
}));
vi.mock("@/lib/ia/tools", () => ({ executarTool: m.executarTool }));

// config e guias têm cache por módulo: sem limpar, um teste herdava o
// que o anterior leu
beforeEach(() => {
  limparCacheIaConfig();
  limparCacheGuias();
});

/** Builder de query fake: só `ia_config` (via getIaConfig real) ainda lê
 *  tabela, com select direto awaited. */
function queryFake() {
  const q = {
    select: () => q,
    eq: () => q,
    then: (res: (v: unknown) => unknown) =>
      Promise.resolve({ data: [], error: null }).then(res),
  };
  return q;
}

/** queryFake com linhas — pra servir uma ia_config específica (ex.:
 *  roteamento desligado). */
function queryComData(data: unknown[]) {
  const q = {
    select: () => q,
    eq: () => q,
    then: (res: (v: unknown) => unknown) =>
      Promise.resolve({ data, error: null }).then(res),
  };
  return q;
}

const CTX_OK = {
  status: "ok",
  profileId: "prof-1",
  role: "coordenacao",
  papeis: ["coordenacao"],
  usados: 1,
  requestId: "req-teste",
};

/** O caminho feliz: sessão, provider, identidade e limite ok. */
function autenticado() {
  m.getClaims.mockResolvedValue({
    data: { claims: { sub: "auth-1" } },
    error: null,
  });
  m.providerConfigurado.mockReturnValue(true);
  m.from.mockImplementation(() => queryFake());
  m.contextoELimiteIa.mockResolvedValue(CTX_OK);
  m.rpc.mockResolvedValue({ data: null, error: null });
}

/** Chamadas do lote de auditoria (uma por mensagem). */
const chamadasLote = () =>
  m.rpc.mock.calls.filter(([fn]) => fn === "registrar_ia_eventos_lote") as [
    string,
    { p_eventos: Record<string, unknown>[] },
  ][];

const req = (
  body: unknown = { messages: [{ role: "user", content: "oi" }] }
) =>
  new Request("http://app.test/api/ia/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

/** Drena o SSE inteiro — a resposta só termina no controller.close(). */
async function lerStream(res: Response): Promise<string> {
  expect(res.body).toBeTruthy();
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let texto = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    texto += dec.decode(value, { stream: true });
  }
  return texto;
}

type EvSse = { type?: string; c?: string; b?: Record<string, unknown> };

/** Eventos data: do SSE, na ordem — o comentário inicial ": ok" fica fora. */
function eventosSse(texto: string): EvSse[] {
  return texto
    .split("\n\n")
    .flatMap((evento) =>
      evento
        .split("\n")
        .filter((linha) => linha.startsWith("data:"))
        .map((linha) => {
          try {
            return JSON.parse(linha.slice(5)) as EvSse;
          } catch {
            return null;
          }
        })
    )
    .filter((ev): ev is EvSse => ev !== null);
}

const chamadasStream = () =>
  m.chamarModeloStream.mock.calls as unknown as [MsgChat[], string, {
    onToken: (t: string) => void;
    signal: AbortSignal;
    clienteAbortou: () => boolean;
    modelo?: string;
    esforco?: string;
    fallbacks?: string[];
    papeis?: string[];
  }][];

describe("gates — JSON antes do stream abrir", () => {
  // a rota mora atrás da mesma flag da bolha — os casos abaixo assumem
  // o ambiente com IA_BOLHA=1 (como o e2e liga explicitamente)
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("IA_BOLHA", "1");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("flag IA_BOLHA desligada devolve 404 antes de autenticar", async () => {
    vi.stubEnv("IA_BOLHA", "0");
    const res = await POST(req());
    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toEqual({
      error: expect.stringContaining("encontrado"),
    });
    // nem sessão nem limite — o gate corta antes de qualquer custo
    expect(m.getClaims).not.toHaveBeenCalled();
    expect(m.contextoELimiteIa).not.toHaveBeenCalled();
    expect(m.chamarModeloStream).not.toHaveBeenCalled();
  });

  it("sem sessão devolve 401 antes de olhar o provider", async () => {
    m.getClaims.mockResolvedValue({ data: { claims: null }, error: null });
    const res = await POST(req());
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({
      error: expect.stringContaining("Sessão"),
    });
    expect(m.providerConfigurado).not.toHaveBeenCalled();
  });

  it("provider não configurado devolve 503 antes de ler identidade/limite", async () => {
    autenticado();
    m.providerConfigurado.mockReturnValue(false);
    const res = await POST(req());
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toEqual({
      error: expect.stringContaining("indisponível"),
    });
    expect(m.contextoELimiteIa).not.toHaveBeenCalled();
    expect(m.from).not.toHaveBeenCalled();
  });

  it("sessão válida sem profile ativo devolve 401 (cadastro não encontrado)", async () => {
    autenticado();
    // ia_contexto_e_limite devolve profile_id null pra inativo/desconhecido
    // (my_profile_id filtra ativo) e não reserva slot
    m.contextoELimiteIa.mockResolvedValue({ status: "sem_cadastro" });
    const res = await POST(req());
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({
      error: expect.stringContaining("Cadastro"),
    });
    expect(m.chamarModeloStream).not.toHaveBeenCalled();
  });

  it("identidade e limite saem numa RPC só, depois do body", async () => {
    autenticado();
    m.chamarModeloStream.mockResolvedValue({ ok: true, content: "oi", toolCalls: [] });
    await lerStream(await POST(req()));
    expect(m.contextoELimiteIa).toHaveBeenCalledTimes(1);
    expect(m.contextoELimiteIa).toHaveBeenCalledWith(expect.anything(), {
      n_mensagens: 1,
    });
    // nada de select em profiles nem my_papeis separados
    expect(m.from).not.toHaveBeenCalledWith("profiles");
    expect(m.rpc).not.toHaveBeenCalledWith("my_papeis");
    // por mensagem sem tool: só o lote do fim vai pelo rpc do client
    expect(m.rpc.mock.calls.map(([fn]) => fn)).toEqual([
      "registrar_ia_eventos_lote",
    ]);
  });

  it("rate limit estourado devolve 429 e não registra a mensagem", async () => {
    autenticado();
    m.contextoELimiteIa.mockResolvedValue({ status: "negado", usados: 20 });
    const res = await POST(req());
    expect(res.status).toBe(429);
    await expect(res.json()).resolves.toEqual({
      error: expect.stringContaining("aguarde"),
    });
    // negado não grava nada: nem lote, nem evento avulso
    expect(m.rpc).not.toHaveBeenCalled();
    expect(m.chamarModeloStream).not.toHaveBeenCalled();
  });

  // REALIZA-283: campos de estado da UI (tools/estado) viajavam nas
  // mensagens e o .strict() derrubava a conversa seguinte. O cliente hoje
  // limpa em montarEnvioChat, mas o contrato do servidor continua duro.
  it("body com campo extra na mensagem devolve 400", async () => {
    autenticado();
    const res = await POST(
      req({
        messages: [
          { role: "assistant", content: "oi!", tools: ["guia_consulta"] },
          { role: "user", content: "pergunta" },
        ],
      })
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      error: expect.stringContaining("inválido"),
    });
    expect(m.contextoELimiteIa).not.toHaveBeenCalled();
    expect(m.rpc).not.toHaveBeenCalled();
  });

  it("body malformado devolve 400 em todas as formas", async () => {
    autenticado();
    const bodies: unknown[] = [
      { messages: [{ role: "user", content: "oi" }], meta: 1 }, // extra no body
      { messages: [] }, // lista vazia
      { messages: [{ role: "tool", content: "resultado" }] }, // role fora do enum
      { messages: [{ role: "user", content: "" }] }, // content vazio
      { messages: [{ role: "user", content: "x".repeat(4001) }] }, // acima de 4000
      {
        messages: Array.from({ length: 21 }, (_, i) => ({
          role: i % 2 ? "assistant" : "user",
          content: `m${i}`,
        })),
      }, // acima de 20
      "não é json", // JSON quebrado no corpo
      {}, // sem messages
    ];
    for (const body of bodies) {
      const res = await POST(req(body));
      expect(res.status).toBe(400);
      await res.json();
    }
    expect(m.rpc).not.toHaveBeenCalledWith(
      "registrar_ia_evento",
      expect.anything()
    );
    expect(m.chamarModeloStream).not.toHaveBeenCalled();
    // malformado nunca gasta slot do limite
    expect(m.contextoELimiteIa).not.toHaveBeenCalled();
  });
});

describe("stream SSE", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("IA_BOLHA", "1");
    autenticado();
  });
  afterEach(() => vi.unstubAllEnvs());

  const passoPlano = (numero: number, dia: string, titulo = `Encontro ${numero}`) => ({
    numero,
    titulo,
    acao: "agendar",
    encontro_id: null,
    data_sugerida: dia,
    data_oficial: "2029-12-01",
    vence_no_caminho: false,
    precondicao: null,
    aviso: null,
  });

  /** Payload realista do plano_em_dia: a base e o caminho repetem passos —
   *  é essa duplicação que o tool-result do modelo deixa de carregar. */
  function planoComCaminho() {
    const passosCaminho = [
      passoPlano(6, "2030-01-05", "Escolhas"),
      passoPlano(7, "2030-01-05", "Metas em ação"),
    ];
    const cenario = {
      id: "fusao_pares",
      rotulo: "fusão em pares",
      viavel: true,
      data: "2030-01-05",
      sessoes: 4,
      ritmo: 1,
      fusao: [[6, 7]],
      decisaoRecesso: null,
      recesso: null,
    };
    return {
      dupla_id: "d-1",
      trilha: "dpp",
      lado: "staff",
      mentor: "Ricardo Alves",
      mentorado: "Ana Beatriz",
      aplicavel: true,
      caminho: {
        ...cenario,
        exigencias: ["fundir 6+7"],
        passos: passosCaminho,
      },
      cenarios: [cenario],
      melhor: cenario,
      em_dia: false,
      estado: "recuperacao",
      nivel: "semana_dupla",
      ritmo: 1,
      sugestao: null,
      plano: null,
      grade: { mentor: true, jovem: true, dias_comuns: 2, sem_grade: false },
      recessos_pendentes: [],
      doc: [
        { kind: "par", html: "<p>Vocês combinam fundir os encontros 6 e 7.</p>" },
        { kind: "par", html: "<p>A dupla fica em dia em 05/01/2030.</p>" },
      ],
      pendencias_registro: [],
      passos: [
        passoPlano(5, "2029-12-20", "Base: roda da vida"),
        passoPlano(6, "2029-12-27", "Base: escolhas"),
      ],
      data_recuperacao: "2030-02-01",
      data_projetada: "2030-02-01",
      cabem_ate_encerramento: { cabem: 8, faltam: 8 },
      alternativa_ritmo: null,
      alternativa_recesso: null,
      encerramento: "2030-03-01",
      avisos: [],
    };
  }

  it("abre text/event-stream e o primeiro byte é o comentário ': ok'", async () => {
    m.chamarModeloStream.mockImplementation(
      async (_msgs: MsgChat[], _s: string, opts: { onToken: (t: string) => void }) => {
        opts.onToken("Tudo certo");
        return { ok: true, content: "Tudo certo", toolCalls: [] };
      }
    );
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(res.headers.get("cache-control")).toContain("no-cache");
    // proxies reverso bufferizam SSE por padrão — o header desliga isso
    expect(res.headers.get("x-accel-buffering")).toBe("no");

    const texto = await lerStream(res);
    // comentário SSE sai antes de qualquer rodada do provider
    expect(texto.startsWith(": ok\n\n")).toBe(true);
    expect(texto).toContain('data: {"type":"token","c":"Tudo certo"}');
    expect(texto).toContain('data: {"type":"done","tools":[],"tools_tentadas":[],"tools_negadas":[]}');
  });

  it("sem plano emite tokens ao vivo antes do done", async () => {
    m.chamarModeloStream.mockImplementation(
      async (_msgs: MsgChat[], _s: string, opts: { onToken: (t: string) => void }) => {
        opts.onToken("Tudo ");
        opts.onToken("certo");
        return { ok: true, content: "Tudo certo", toolCalls: [] };
      }
    );

    const eventos = eventosSse(await lerStream(await POST(req())));
    const tokens = eventos.filter((ev) => ev.type === "token");
    const fim = eventos.findIndex((ev) => ev.type === "done");

    expect(tokens.map((ev) => ev.c)).toEqual(["Tudo ", "certo"]);
    expect(eventos.findIndex((ev) => ev.type === "token")).toBeLessThan(fim);
  });

  it("o resumo 'resposta' sai no lote com o request_id da reserva", async () => {
    m.chamarModeloStream.mockResolvedValue({
      ok: true,
      content: "oi",
      toolCalls: [],
    });
    await lerStream(await POST(req()));
    const lotes = chamadasLote();
    expect(lotes).toHaveLength(1);
    expect(lotes[0][1].p_eventos).toEqual([
      expect.objectContaining({
        canal: "chat",
        tool: "resposta",
        request_id: "req-teste",
        ok: true,
        iteracoes: 1,
        // hash curto do system prompt montado — compara métricas
        // antes/depois de mexer no prompt
        args: expect.objectContaining({
          prompt_v: expect.stringMatching(/^[0-9a-f]{8}$/),
        }),
      }),
    ]);
    expect(m.rpc).not.toHaveBeenCalledWith(
      "registrar_ia_evento",
      expect.anything()
    );
  });

  it("monta o histórico com o system prompt real e a sessão = profile", async () => {
    m.chamarModeloStream.mockResolvedValue({
      ok: true,
      content: "oi",
      toolCalls: [],
    });
    await lerStream(await POST(req()));
    const [msgs, sessao] = chamadasStream()[0];
    // system prompt na primeira posição, com o label do papel dentro
    expect(msgs[0].role).toBe("system");
    expect(msgs[0].content).toContain("Coordenação");
    expect(msgs[1]).toEqual({ role: "user", content: "oi" });
    // sessão estável por usuário — o provider Go exige pra rotear
    expect(sessao).toBe("prof-1");
  });

  it("roda o loop de tools: call → executarTool → status → resposta", async () => {
    m.executarTool.mockResolvedValue({
      ok: true,
      dados: { total: 0, duplas: [] },
    });
    m.chamarModeloStream
      // rodada 1: o modelo pede a tool
      .mockResolvedValueOnce({
        ok: true,
        content: "",
        toolCalls: [
          {
            id: "call_1",
            type: "function",
            function: { name: "resumo_semana", arguments: "{}" },
          },
        ],
      })
      // rodada 2: responde com o que a tool devolveu
      .mockImplementationOnce(
        async (_msgs: MsgChat[], _s: string, opts: { onToken: (t: string) => void }) => {
          opts.onToken("Sem duplas em risco.");
          return { ok: true, content: "Sem duplas em risco.", toolCalls: [] };
        }
      );

    const texto = await lerStream(await POST(req()));

    // a tool roda com o client da sessão, no canal chat, com o
    // request_id da reserva pra auditoria correlacionada
    expect(m.executarTool).toHaveBeenCalledWith(
      "resumo_semana",
      {},
      expect.anything(),
      "chat",
      ["coordenacao"], // papéis já resolvidos pela rota — a tool não refaz
      undefined, // autorProfileId — idem
      "req-teste",
      {
        coletarEvento: expect.any(Function), // auditoria vai no lote do fim
        dedupKey: "prof-1", // sessão = profile: dedup de leitura na conversa
      }
    );
    // o status chega com o rótulo por tool (STATUS_TOOL em lib/ia/ui.ts)
    expect(texto).toContain(
      'data: {"type":"status","t":"Lendo o resumo da semana…"}'
    );
    expect(texto).toContain('data: {"type":"done","tools":["resumo_semana"],"tools_tentadas":["resumo_semana"],"tools_negadas":[]}');

    // a resposta da tool entra no histórico da rodada seguinte
    const hist2 = chamadasStream()[1][0];
    const toolMsg = hist2.find((x) => x.role === "tool");
    expect(toolMsg).toMatchObject({
      role: "tool",
      tool_call_id: "call_1",
      name: "resumo_semana",
    });
    expect(JSON.parse(String(toolMsg?.content))).toEqual({
      ok: true,
      dados: { total: 0, duplas: [] },
    });
  });

  it("rodada final vazia com plano emite a resposta determinística", async () => {
    const passo = (numero: number, data: string) => ({
      numero,
      titulo: `Encontro ${numero}`,
      acao: "agendar",
      encontro_id: null,
      data_sugerida: data,
      data_oficial: data,
      vence_no_caminho: false,
      precondicao: null,
      aviso: null,
    });
    m.executarTool.mockResolvedValue({
      ok: true,
      dados: {
        dupla_id: "d1",
        mentor: "Rogério",
        mentorado: "Jhonatan",
        aplicavel: true,
        em_dia: false,
        estado: "recuperacao",
        passos: [passo(6, "2026-12-20"), passo(7, "2026-12-20")],
        caminho: {
          rotulo: "fusão em pares",
          data: "2026-12-20",
          sessoes: 8,
          ritmo: 1,
          fusao: [[6, 7]],
          decisaoRecesso: null,
          exigencias: [],
          passos: [passo(6, "2026-12-20"), passo(7, "2026-12-20")],
        },
        pendencias_registro: [],
        recessos_pendentes: [],
        grade: null,
        doc: null,
        avisos: [],
        nivel: null,
        sugestao: null,
        melhor: null,
        cenarios: [],
        data_recuperacao: "2026-12-20",
        data_projetada: null,
        cabem_ate_encerramento: null,
        encerramento: "2027-03-05",
      },
    });
    m.chamarModeloStream
      .mockResolvedValueOnce({
        ok: true,
        content: "",
        toolCalls: [
          {
            id: "call_plano",
            type: "function",
            function: {
              name: "plano_em_dia",
              arguments: '{"dupla_id":"d1"}',
            },
          },
        ],
      })
      // o modelo fecha a rodada sem texto, como no caso real de fusão
      .mockResolvedValueOnce({ ok: true, content: "", toolCalls: [] });

    const texto = await lerStream(await POST(req()));
    expect(texto).toContain("A dupla fica em dia em 20/12/2026");
    expect(texto).toContain('"type":"done"');
  });

  it("limita o fan-out de tools por rodada e sintetiza o excedente", async () => {
    m.executarTool.mockResolvedValue({
      ok: true,
      dados: { total: 0, duplas: [] },
    });
    const calls = Array.from({ length: 9 }, (_, i) => ({
      id: `call_${i}`,
      type: "function" as const,
      function: { name: "resumo_semana", arguments: "{}" },
    }));
    m.chamarModeloStream
      .mockResolvedValueOnce({ ok: true, content: "", toolCalls: calls })
      .mockImplementationOnce(
        async (
          _msgs: MsgChat[],
          _s: string,
          opts: { onToken: (t: string) => void }
        ) => {
          opts.onToken("Feito.");
          return { ok: true, content: "Feito.", toolCalls: [] };
        }
      );

    const texto = await lerStream(await POST(req()));
    expect(m.executarTool).toHaveBeenCalledTimes(8);
    const hist2 = chamadasStream()[1][0];
    const tools = hist2.filter((x) => x.role === "tool");
    expect(tools).toHaveLength(9);
    expect(String(tools[8].content)).toContain("limite de consultas");
    expect(texto).toContain("Feito.");
  });

  it("fallback JSON com tool_call pura não ressuscita o parcial do stream", async () => {
    m.executarTool.mockResolvedValue({ ok: true, dados: { total: 0, duplas: [] } });
    m.chamarModeloStream
      // stream parcial: emite um rascunho e cai
      .mockImplementationOnce(
        async (
          _msgs: MsgChat[],
          _s: string,
          opts: { onToken: (t: string) => void }
        ) => {
          opts.onToken("Rascunho abortado");
          return { ok: false, erro: "stream caiu", fallback: true };
        }
      )
      // rodada seguinte: sem texto, forçando o caminho que liberaria
      // qualquer preâmbulo retido — é aqui que o parcial antigo vazaria
      .mockImplementationOnce(async () => {
        return { ok: true, content: "", toolCalls: [] };
      });
    // o fallback JSON volta só com tool_call, sem content
    m.chamarModelo.mockResolvedValueOnce({
      ok: true,
      mensagem: {
        role: "assistant",
        content: "",
        tool_calls: [
          {
            id: "call_1",
            type: "function",
            function: { name: "resumo_semana", arguments: "{}" },
          },
        ],
      },
    });

    const texto = await lerStream(await POST(req()));
    const eventos = eventosSse(texto);
    const parcial = eventos.findIndex((ev) => ev.c === "Rascunho abortado");
    const reset = eventos.findIndex((ev) => ev.type === "reset");

    // o parcial chega ao vivo, mas o reset o descarta antes da tool —
    // e nada depois do reset ressuscita esse texto
    expect(parcial).toBeGreaterThanOrEqual(0);
    expect(reset).toBeGreaterThan(parcial);
    expect(eventos.slice(reset + 1).filter((ev) => ev.type === "token")).toEqual([]);
    // rodada final vazia sem plano vira erro com retry, não done silencioso
    expect(texto).toContain('"type":"error"');
  });

  it("escrita em prévia emite o card de confirmação e SANITIZA o tool-result (REALIZA-126)", async () => {
    // o envelope sai da executarTool completo (confirmacao_id incluso) —
    // a rota é quem o divide: o id vai só pro UiBloco do card (a via de
    // approve é POST /api/ia/confirmacao) e o histórico do modelo recebe
    // o marcador sem id. Com o id na mão a tool se auto-aprovaria.
    m.executarTool.mockResolvedValue({
      ok: true,
      dados: {
        pendente_confirmacao: {
          confirmacao_id: "conf-secreto-1",
          tool: "agendar_encontro",
          args: { dupla_id: "d-1", numero: 6 },
          resumo: "Agendar o 6º encontro da dupla em 2099-01-05",
          expira_em_minutos: 10,
          instrucao: "Nada foi alterado ainda.",
        },
      },
    });
    m.chamarModeloStream
      .mockResolvedValueOnce({
        ok: true,
        content: "",
        toolCalls: [
          {
            id: "call_w",
            type: "function",
            function: { name: "agendar_encontro", arguments: "{}" },
          },
        ],
      })
      .mockImplementationOnce(
        async (_msgs: MsgChat[], _s: string, opts: { onToken: (t: string) => void }) => {
          opts.onToken("Confirma no card.");
          return { ok: true, content: "Confirma no card.", toolCalls: [] };
        }
      );

    const texto = await lerStream(await POST(req()));

    // o card chega pelo evento ui ANTES da resposta do modelo — com o
    // request_id da reserva pra correlação prévia×execução no card→endpoint
    expect(texto).toContain(
      'data: {"type":"ui","b":{"kind":"confirmacao","confirmacao_id":"conf-secreto-1"'
    );
    expect(texto).toContain('"resumo":"Agendar o 6º encontro da dupla em 2099-01-05"');
    expect(texto).toContain('"request_id":"req-teste"');

    // e o que volta ao modelo NÃO carrega o id — é a garantia de que a
    // tool não se auto-aprova mesmo que o modelo tente re-chamar
    const hist2 = chamadasStream()[1][0];
    const toolMsg = hist2.find((x) => x.role === "tool");
    expect(toolMsg).toMatchObject({ name: "agendar_encontro" });
    expect(String(toolMsg?.content)).not.toContain("confirmacao_id");
    expect(String(toolMsg?.content)).not.toContain("conf-secreto-1");
    expect(JSON.parse(String(toolMsg?.content))).toEqual({
      ok: true,
      dados: {
        status: "aguardando_confirmacao_humana",
        resumo: "Agendar o 6º encontro da dupla em 2099-01-05",
      },
    });
  });

  it("depois de uma ação confirmada, a leitura guardada antes não vale", async () => {
    m.executarTool.mockResolvedValue({ ok: true, dados: {} });
    m.chamarModeloStream
      .mockResolvedValueOnce({
        ok: true,
        content: "",
        toolCalls: [
          {
            id: "call_1",
            type: "function",
            function: { name: "resumo_semana", arguments: "{}" },
          },
        ],
      })
      .mockResolvedValueOnce({ ok: true, content: "ok", toolCalls: [] });
    await lerStream(
      await POST(
        req({ messages: [{ role: "user", content: "oi" }], confirmou: 1700 })
      )
    );
    expect(m.executarTool.mock.calls.at(-1)?.at(-1)).toMatchObject({
      dedupKey: "prof-1@1700",
    });
  });

  it("papeis vazio cai no papel do profile", async () => {
    m.contextoELimiteIa.mockResolvedValue({
      ...CTX_OK,
      role: "mentor",
      papeis: [],
    });
    m.executarTool.mockResolvedValue({ ok: true, dados: {} });
    m.chamarModeloStream
      .mockResolvedValueOnce({
        ok: true,
        content: "",
        toolCalls: [
          {
            id: "call_1",
            type: "function",
            function: { name: "resumo_semana", arguments: "{}" },
          },
        ],
      })
      .mockResolvedValueOnce({ ok: true, content: "ok", toolCalls: [] });

    await lerStream(await POST(req()));
    expect(m.executarTool).toHaveBeenCalledWith(
      "resumo_semana",
      {},
      expect.anything(),
      "chat",
      ["mentor"],
      undefined,
      "req-teste",
      { coletarEvento: expect.any(Function), dedupKey: "prof-1" }
    );
  });

  it("eventos das tools vão junto do resumo numa chamada só do lote", async () => {
    // executarTool real chama coletarEvento em vez de gravar; o mock imita
    m.executarTool.mockImplementation(
      async (
        nome: string,
        _a: unknown,
        _s: unknown,
        canal: string,
        _p: unknown,
        _autor: unknown,
        requestId: string,
        opcoes: { coletarEvento: (ev: Record<string, unknown>) => void }
      ) => {
        opcoes.coletarEvento({
          canal,
          tool: nome,
          args: {},
          ok: true,
          erro: null,
          duracao_ms: 5,
          request_id: requestId,
        });
        return { ok: true, dados: {} };
      }
    );
    const call = (id: string, name: string) => ({
      id,
      type: "function",
      function: { name, arguments: "{}" },
    });
    m.chamarModeloStream
      .mockResolvedValueOnce({
        ok: true,
        content: "",
        toolCalls: [call("c1", "resumo_semana"), call("c2", "minhas_duplas")],
      })
      .mockResolvedValueOnce({ ok: true, content: "pronto", toolCalls: [] });

    await lerStream(await POST(req()));

    // uma RPC de escrita por mensagem: 2 tools + resumo no mesmo lote
    expect(m.rpc).toHaveBeenCalledTimes(1);
    const lotes = chamadasLote();
    expect(lotes).toHaveLength(1);
    const evs = lotes[0][1].p_eventos;
    expect(evs.map((e) => e.tool)).toEqual([
      "resumo_semana",
      "minhas_duplas",
      "resposta",
    ]);
    expect(evs.every((e) => e.request_id === "req-teste")).toBe(true);
  });

  it("texto+tool sem plano emite reset e não duplica o preâmbulo", async () => {
    m.executarTool.mockResolvedValue({ ok: true, dados: { total: 0 } });
    m.chamarModeloStream
      .mockImplementationOnce(
        async (_msgs: MsgChat[], _s: string, opts: { onToken: (t: string) => void }) => {
          opts.onToken("Vou consultar os dados e já te digo.");
          return {
            ok: true,
            content: "Vou consultar os dados e já te digo.",
            toolCalls: [
              {
                id: "c-pre",
                type: "function",
                function: { name: "resumo_semana", arguments: "{}" },
              },
            ],
          };
        }
      )
      .mockImplementationOnce(
        async (_msgs: MsgChat[], _s: string, opts: { onToken: (t: string) => void }) => {
          opts.onToken("Resposta final sem repetir o preâmbulo.");
          return {
            ok: true,
            content: "Resposta final sem repetir o preâmbulo.",
            toolCalls: [],
          };
        }
      );

    const texto = await lerStream(await POST(req()));
    const eventos = eventosSse(texto);
    const preambulo = eventos.findIndex(
      (ev) => ev.c === "Vou consultar os dados e já te digo."
    );
    const reset = eventos.findIndex((ev) => ev.type === "reset");
    const depoisDoReset = eventos.slice(reset + 1).filter((ev) => ev.type === "token");

    expect(preambulo).toBeGreaterThanOrEqual(0);
    expect(reset).toBeGreaterThan(preambulo);
    expect(
      eventos.filter((ev) => ev.c === "Vou consultar os dados e já te digo.")
    ).toHaveLength(1);
    expect(depoisDoReset.map((ev) => ev.c).join("")).toBe(
      "Resposta final sem repetir o preâmbulo."
    );
    expect(texto).toContain('"tools_tentadas":["resumo_semana"]');
  });

  it("com plano segura o preâmbulo e o libera quando a rodada seguinte não produz resposta", async () => {
    m.executarTool.mockImplementation(async (nome: string) =>
      nome === "plano_em_dia"
        ? { ok: true, dados: planoComCaminho() }
        : { ok: true, dados: { total: 0 } }
    );
    m.chamarModeloStream
      .mockResolvedValueOnce({
        ok: true,
        content: "",
        toolCalls: [
          {
            id: "c-plano",
            type: "function",
            function: { name: "plano_em_dia", arguments: "{}" },
          },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        content: "A dupla fica em dia em 05/01/2030.",
        toolCalls: [
          {
            id: "c-pre",
            type: "function",
            function: { name: "resumo_semana", arguments: "{}" },
          },
        ],
      })
      .mockResolvedValueOnce({ ok: true, content: "", toolCalls: [] });

    const texto = await lerStream(await POST(req()));

    expect(texto).toContain('"c":"A dupla fica em dia em 05/01/2030."');
    expect(texto).toContain('data: {"type":"done"');
  });

  it("done separa tool tentada e negada da lista de tools que serviram resposta", async () => {
    m.executarTool.mockResolvedValue({
      ok: false,
      erro: "agendar_encontro não está disponível pro seu papel",
    });
    m.chamarModeloStream
      .mockResolvedValueOnce({
        ok: true,
        content: "",
        toolCalls: [
          {
            id: "c-neg",
            type: "function",
            function: { name: "agendar_encontro", arguments: "{}" },
          },
        ],
      })
      .mockResolvedValueOnce({ ok: true, content: "Quem agenda é a dupla.", toolCalls: [] });

    const texto = await lerStream(await POST(req()));

    expect(texto).toContain(
      '"tools":[],"tools_tentadas":["agendar_encontro"],"tools_negadas":["agendar_encontro"]'
    );
  });

  it("ao esgotar as iterações faz síntese final sem tools em vez de erro", async () => {
    m.executarTool.mockResolvedValue({ ok: true, dados: { total: 0 } });
    const chamadaTool = (id: string) => ({
      ok: true,
      content: "",
      toolCalls: [
        {
          id,
          type: "function",
          function: { name: "resumo_semana", arguments: "{}" },
        },
      ],
    });
    for (let i = 0; i < 6; i++) {
      m.chamarModeloStream.mockResolvedValueOnce(chamadaTool(`c-${i}`));
    }
    m.chamarModeloStream.mockResolvedValueOnce({
      ok: true,
      content: "Síntese com o que já foi consultado.",
      toolCalls: [],
    });

    const texto = await lerStream(await POST(req()));
    const chamadas = chamadasStream();

    expect(chamadas).toHaveLength(7);
    expect(chamadas[6][2].papeis).toEqual([]);
    expect(texto).toContain('"c":"Síntese com o que já foi consultado."');
    expect(texto).toContain('data: {"type":"done"');
    expect(texto).not.toContain('"type":"error"');
  });

  it("com plano não vaza token antes da validação", async () => {
    m.executarTool.mockResolvedValue({ ok: true, dados: planoComCaminho() });
    m.chamarModeloStream
      .mockResolvedValueOnce({
        ok: true,
        content: "",
        toolCalls: [
          {
            id: "c-plano",
            type: "function",
            function: { name: "plano_em_dia", arguments: "{}" },
          },
        ],
      })
      .mockImplementationOnce(
        async (_msgs: MsgChat[], _s: string, opts: { onToken: (t: string) => void }) => {
          opts.onToken("A dupla fica ");
          opts.onToken("em dia em 05/01/2030.");
          return {
            ok: true,
            content: "A dupla fica em dia em 05/01/2030.",
            toolCalls: [],
          };
        }
      );

    const eventos = eventosSse(await lerStream(await POST(req())));
    const tokens = eventos.filter((ev) => ev.type === "token");

    // a rodada depois do plano é bufferizada: nada de fragmento cru antes
    // do guarda; a única emissão é o texto validado inteiro
    expect(tokens.map((ev) => ev.c)).toEqual([
      "A dupla fica em dia em 05/01/2030.",
    ]);
    expect(m.chamarModelo).not.toHaveBeenCalled();
  });

  it("tool-result do plano vai enxuto ao modelo e completo ao card", async () => {
    const payload = planoComCaminho();
    m.executarTool.mockResolvedValue({ ok: true, dados: payload });
    m.chamarModeloStream
      .mockResolvedValueOnce({
        ok: true,
        content: "",
        toolCalls: [
          {
            id: "c-plano",
            type: "function",
            function: { name: "plano_em_dia", arguments: "{}" },
          },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        content: "A dupla fica em dia em 05/01/2030.",
        toolCalls: [],
      });

    const texto = await lerStream(await POST(req()));
    const hist2 = chamadasStream()[1][0];
    const toolMsg = hist2.find((x) => x.role === "tool");
    const contentModelo = String(toolMsg?.content);
    const resultado = JSON.parse(contentModelo) as {
      ok: boolean;
      dados: Record<string, unknown> & {
        caminho?: { passos?: Record<string, unknown>[] };
      };
    };
    const dadosModelo = resultado.dados;
    const passosCaminho = dadosModelo.caminho?.passos ?? [];
    const ui = eventosSse(texto).find((ev) => ev.type === "ui")?.b as
      | {
          passos?: { titulo?: string; data?: string }[];
          doc?: unknown;
        }
      | undefined;

    // medida do payload: sem os passos-base duplicados e sem o doc, mas
    // com o caminho completo (nomes e datas que o modelo precisa narrar)
    const completoModelo = JSON.stringify({ ok: true, dados: payload });
    expect(contentModelo.length).toBeLessThan(completoModelo.length);
    expect(dadosModelo.passos).toEqual([]);
    expect("doc" in dadosModelo).toBe(false);
    expect(dadosModelo.mentor).toBe("Ricardo Alves");
    expect(dadosModelo.mentorado).toBe("Ana Beatriz");
    expect(passosCaminho).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ titulo: "Escolhas", data_sugerida: "2030-01-05" }),
        expect.objectContaining({ titulo: "Metas em ação", data_sugerida: "2030-01-05" }),
      ])
    );

    // o evento de UI continua completo: passos efetivos e doc do combinado
    expect(ui?.passos?.map((p) => p.titulo)).toEqual(["Escolhas", "Metas em ação"]);
    expect(ui?.passos?.map((p) => p.data)).toEqual(["2030-01-05", "2030-01-05"]);
    expect(ui?.doc).toEqual(payload.doc);
  });

  it("o guarda não aceita data que só existia nos passos-base removidos", async () => {
    m.executarTool.mockResolvedValue({ ok: true, dados: planoComCaminho() });
    m.chamarModeloStream
      .mockResolvedValueOnce({
        ok: true,
        content: "",
        toolCalls: [
          {
            id: "c-plano",
            type: "function",
            function: { name: "plano_em_dia", arguments: "{}" },
          },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        content: "A dupla fica em dia em 20/12/2029.",
        toolCalls: [],
      });
    m.chamarModelo.mockResolvedValue({ ok: false, erro: "sem correção" });

    const texto = await lerStream(await POST(req()));

    // 20/12/2029 era só da simulação base, que o modelo já não recebe;
    // o guarda corrige pra data do caminho em vez de validar a inventada
    expect(texto).not.toContain('"c":"A dupla fica em dia em 20/12/2029.');
    expect(texto).toContain("05/01/2030");
  });

  it("resposta truncada com plano passa pelo guarda antes de aparecer", async () => {
    m.executarTool.mockResolvedValue({
      ok: true,
      dados: {
        aplicavel: true,
        estado: "recuperacao",
        em_dia: false,
        melhor: null,
        caminho: null,
        cenarios: [],
      },
    });
    m.chamarModeloStream
      .mockResolvedValueOnce({
        ok: true,
        content: "",
        toolCalls: [
          {
            id: "c-plano",
            type: "function",
            function: { name: "plano_em_dia", arguments: "{}" },
          },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        content: "Recupera em 01/01/2030",
        toolCalls: [],
        truncado: true,
      });
    m.chamarModelo.mockResolvedValue({ ok: false, erro: "sem correção" });

    const texto = await lerStream(await POST(req()));

    expect(texto).not.toContain('"c":"Recupera em 01/01/2030');
    expect(texto).toContain('data: {"type":"done"');
  });

  it("fallback JSON com parcial emite reset antes do content novo", async () => {
    m.chamarModeloStream.mockImplementation(
      async (_msgs: MsgChat[], _s: string, opts: { onToken: (t: string) => void }) => {
        opts.onToken("Rascunho abortado");
        return { ok: false, erro: "stream caiu", fallback: true };
      }
    );
    m.chamarModelo.mockResolvedValue({
      ok: true,
      mensagem: { role: "assistant", content: "Resposta via JSON." },
    });

    const eventos = eventosSse(await lerStream(await POST(req())));
    const parcial = eventos.findIndex((ev) => ev.c === "Rascunho abortado");
    const reset = eventos.findIndex((ev) => ev.type === "reset");
    const novo = eventos.findIndex((ev) => ev.c === "Resposta via JSON.");

    expect(parcial).toBeGreaterThanOrEqual(0);
    expect(reset).toBeGreaterThan(parcial);
    expect(novo).toBeGreaterThan(reset);
    expect(eventos.slice(reset + 1).filter((ev) => ev.type === "token").map((ev) => ev.c).join("")).toBe(
      "Resposta via JSON."
    );
  });

  it("erro do provider depois de parcial emite reset antes do error", async () => {
    m.chamarModeloStream.mockImplementation(
      async (_msgs: MsgChat[], _s: string, opts: { onToken: (t: string) => void }) => {
        opts.onToken("Parcial visível");
        return { ok: false, erro: "caiu geral" };
      }
    );

    const eventos = eventosSse(await lerStream(await POST(req())));
    const parcial = eventos.findIndex((ev) => ev.c === "Parcial visível");
    const reset = eventos.findIndex((ev) => ev.type === "reset");
    const erro = eventos.findIndex((ev) => ev.type === "error");

    expect(parcial).toBeGreaterThanOrEqual(0);
    expect(reset).toBeGreaterThan(parcial);
    expect(erro).toBeGreaterThan(reset);
  });

  it("fallback sem orçamento descarta o parcial antes do error", async () => {
    const agora = Date.now;
    let adiantar = 0;
    const relogio = vi
      .spyOn(Date, "now")
      .mockImplementation(() => agora() + adiantar);
    try {
      m.chamarModeloStream.mockImplementation(
        async (
          _msgs: MsgChat[],
          _s: string,
          opts: { onToken: (t: string) => void }
        ) => {
          opts.onToken("Parcial sem orçamento");
          adiantar = 60_000;
          return { ok: false, erro: "stream caiu", fallback: true };
        }
      );

      const eventos = eventosSse(await lerStream(await POST(req())));
      const parcial = eventos.findIndex(
        (ev) => ev.c === "Parcial sem orçamento"
      );
      const reset = eventos.findIndex((ev) => ev.type === "reset");
      const erro = eventos.findIndex((ev) => ev.type === "error");

      expect(parcial).toBeGreaterThanOrEqual(0);
      expect(reset).toBeGreaterThan(parcial);
      expect(erro).toBeGreaterThan(reset);
    } finally {
      relogio.mockRestore();
    }
  });

  it("provider sem SSE refaz a rodada em JSON (fallback) e emite o resto", async () => {
    m.chamarModeloStream.mockResolvedValue({
      ok: false,
      erro: "provider recusou stream",
      fallback: true,
    });
    m.chamarModelo.mockResolvedValue({
      ok: true,
      mensagem: { role: "assistant", content: "Resposta via JSON." },
    });

    const texto = await lerStream(await POST(req()));
    expect(m.chamarModelo).toHaveBeenCalled();
    expect(texto).toContain(
      'data: {"type":"token","c":"Resposta via JSON."}'
    );
    expect(texto).toContain('data: {"type":"done","tools":[],"tools_tentadas":[],"tools_negadas":[]}');
  });

  it("falha do provider vira evento error no stream, não exception", async () => {
    m.chamarModeloStream.mockResolvedValue({
      ok: false,
      erro: "caiu geral",
    });
    const res = await POST(req());
    expect(res.status).toBe(200); // o stream já abriu — o erro é evento
    const texto = await lerStream(res);
    expect(texto).toContain('data: {"type":"error","e":"caiu geral"}');
  });

  it("falha marcada dormindo chega no evento error (REALIZA-363)", async () => {
    m.chamarModeloStream.mockResolvedValue({
      ok: false,
      erro: "quota esgotada",
      dormindo: true,
    });
    const res = await POST(req());
    const texto = await lerStream(res);
    expect(texto).toContain(
      'data: {"type":"error","e":"quota esgotada","dormindo":true}'
    );
  });

  it("dormindo viaja pelo fallback JSON também — é o resultado que falha", async () => {
    m.chamarModeloStream.mockResolvedValue({
      ok: false,
      erro: "provider recusou stream",
      fallback: true,
      dormindo: true,
    });
    m.chamarModelo.mockResolvedValue({
      ok: false,
      erro: "quota esgotada",
      dormindo: true,
    });
    const res = await POST(req());
    const texto = await lerStream(res);
    expect(texto).toContain(
      'data: {"type":"error","e":"quota esgotada","dormindo":true}'
    );
  });

  it("erro não-dormindo não leva a flag — erro real segue genérico", async () => {
    m.chamarModeloStream.mockResolvedValue({
      ok: false,
      erro: "payload inválido",
      fallback: true,
    });
    m.chamarModelo.mockResolvedValue({
      ok: false,
      erro: "payload inválido",
    });
    const res = await POST(req());
    const texto = await lerStream(res);
    expect(texto).toContain('data: {"type":"error","e":"payload inválido"}');
    expect(texto).not.toContain("dormindo");
  });
});

describe("roteador — papel × tarefa e auditoria (REALIZA-299)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("IA_BOLHA", "1");
    vi.stubEnv("IA_MODEL", "base-env");
    vi.stubEnv("IA_MODEL_LEVE", "leve-env");
    vi.stubEnv("IA_MODEL_MEDIO", "medio-env");
    vi.stubEnv("IA_MODEL_FORTE", "forte-env");
    autenticado();
    m.chamarModeloStream.mockResolvedValue({
      ok: true,
      content: "ok",
      toolCalls: [],
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  const MSG_ANALISE = "analise as duplas em risco e me dê um diagnóstico";

  it("o evento 'resposta' grava args.roteador {tier, tarefa, papel} coerente com a pergunta", async () => {
    await lerStream(await POST(req()));
    const evs = chamadasLote()[0][1].p_eventos;
    const resposta = evs.find((e) => e.tool === "resposta")!;
    expect(resposta.tier).toBe("rapido");
    expect(resposta.args).toMatchObject({
      roteador: { tier: "rapido", tarefa: "saudacao", papel: "coordenacao" },
    });
  });

  it("coord com pedido analítico cai no forte — modelo vem do env do tier", async () => {
    await lerStream(
      await POST(req({ messages: [{ role: "user", content: MSG_ANALISE }] }))
    );
    expect(chamadasStream()[0][2].modelo).toBe("forte-env");
    const resposta = chamadasLote()[0][1].p_eventos.find(
      (e) => e.tool === "resposta"
    )!;
    expect(resposta.tier).toBe("forte");
    expect(resposta.args).toMatchObject({
      roteador: { tier: "forte", tarefa: "analise", papel: "coordenacao" },
    });
    // o forte sempre carrega o médio como último degrau da cadeia
    expect(chamadasStream()[0][2].fallbacks).toEqual(["medio-env"]);
  });

  it("mentor com o MESMO pedido analítico capa no balanceado", async () => {
    m.contextoELimiteIa.mockResolvedValue({
      ...CTX_OK,
      role: "mentor_dpp",
      papeis: ["mentor_dpp"],
    });
    await lerStream(
      await POST(req({ messages: [{ role: "user", content: MSG_ANALISE }] }))
    );
    expect(chamadasStream()[0][2].modelo).toBe("medio-env");
    const resposta = chamadasLote()[0][1].p_eventos.find(
      (e) => e.tool === "resposta"
    )!;
    expect(resposta.tier).toBe("balanceado");
    expect(resposta.args).toMatchObject({
      roteador: { tier: "balanceado", tarefa: "analise", papel: "mentor_dpp" },
    });
  });

  it("tier rapido sai sem tools anunciadas; balanceado leva os papéis", async () => {
    await lerStream(await POST(req())); // "oi" → rapido
    expect(chamadasStream()[0][2].papeis).toEqual([]);

    m.chamarModeloStream.mockClear();
    await lerStream(
      await POST(
        req({ messages: [{ role: "user", content: "como está minha dupla?" }] })
      )
    );
    expect(chamadasStream()[0][2].papeis).toEqual(["coordenacao"]);
  });

  // REALIZA-465: pergunta curta de insight não é saudação. Antes ela caía
  // no rapido, o payload saía com papeis: [] e o modelo respondia "não
  // tenho acesso" com os dados existindo.
  it("insight curto cai no balanceado com os papéis e as tools", async () => {
    const casos = [
      "e a adesão",
      "e a saúde",
      "e a adoção",
      "qual o indicador de adesão?",
    ];
    for (const pergunta of casos) {
      m.chamarModeloStream.mockClear();
      await lerStream(
        await POST(req({ messages: [{ role: "user", content: pergunta }] }))
      );
      expect(chamadasStream()[0][2].papeis).toEqual(["coordenacao"]);
      const resposta = chamadasLote().at(-1)![1].p_eventos.find(
        (e) => e.tool === "resposta"
      )!;
      expect(resposta.tier).toBe("balanceado");
      expect(resposta.args).toMatchObject({
        roteador: { tier: "balanceado", papel: "coordenacao" },
      });
    }
  });

  it("follow-up curto depois de resposta mantém o tier com tools", async () => {
    await lerStream(
      await POST(
        req({
          messages: [
            { role: "user", content: "como estão as duplas?" },
            { role: "assistant", content: "Duas em atenção e uma em risco." },
            { role: "user", content: "e a adesão" },
          ],
        })
      )
    );
    expect(chamadasStream()[0][2].papeis).toEqual(["coordenacao"]);
    const resposta = chamadasLote()[0][1].p_eventos.find(
      (e) => e.tool === "resposta"
    )!;
    expect(resposta.tier).toBe("balanceado");
    expect(resposta.args).toMatchObject({
      roteador: { tier: "balanceado", tarefa: "sintese", papel: "coordenacao" },
    });
  });

  it("saudação pura no meio do papo continua rapido, sem tools", async () => {
    await lerStream(
      await POST(
        req({
          messages: [
            { role: "user", content: "como estão as duplas?" },
            { role: "assistant", content: "Duas em atenção e uma em risco." },
            { role: "user", content: "obrigado!" },
          ],
        })
      )
    );
    expect(chamadasStream()[0][2].papeis).toEqual([]);
    const resposta = chamadasLote()[0][1].p_eventos.find(
      (e) => e.tool === "resposta"
    )!;
    expect(resposta.tier).toBe("rapido");
  });

  it("roteamento desligado na config cai no balanceado pra todos", async () => {
    m.from.mockImplementation(() =>
      queryComData([{ chave: "roteamento", valor: false }])
    );
    await lerStream(
      await POST(req({ messages: [{ role: "user", content: MSG_ANALISE }] }))
    );
    expect(chamadasStream()[0][2].modelo).toBe("medio-env");
    const resposta = chamadasLote()[0][1].p_eventos.find(
      (e) => e.tool === "resposta"
    )!;
    expect(resposta.tier).toBe("balanceado");
  });

  it("pergunta de plano sobe o esforço para médio; conversa comum fica no baixo", async () => {
    m.from.mockImplementation(() =>
      queryComData([
        {
          chave: "esforco",
          valor: { balanceado: "baixo", forte: "alto", rapido: "baixo" },
        },
      ])
    );
    m.chamarModeloStream.mockResolvedValue({
      ok: true,
      content: "ok",
      toolCalls: [],
    });

    await lerStream(
      await POST(
        req({
          messages: [
            { role: "user", content: "como a dupla fica em dia no recesso?" },
          ],
        })
      )
    );
    expect(chamadasStream().at(-1)![2].esforco).toBe("medio");

    await lerStream(
      await POST(req({ messages: [{ role: "user", content: "oi, tudo bem?" }] }))
    );
    expect(chamadasStream().at(-1)![2].esforco).toBe("baixo");
  });
});

describe("origem 'pill' no Body (spec 026, FR-014)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("IA_BOLHA", "1");
    autenticado();
    m.chamarModeloStream.mockResolvedValue({
      ok: true,
      content: "ok",
      toolCalls: [],
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("origem:'pill' passa no strict e sai no args do evento 'resposta'", async () => {
    await lerStream(
      await POST(
        req({
          messages: [{ role: "user", content: "Quem está em risco?" }],
          origem: "pill",
        })
      )
    );
    const resposta = chamadasLote()[0][1].p_eventos.find(
      (e) => e.tool === "resposta"
    )!;
    expect(resposta.args).toMatchObject({ origem: "pill" });
    // e nunca vira prompt: o histórico do modelo leva só a pergunta
    const hist = chamadasStream()[0][0];
    expect(JSON.stringify(hist)).not.toContain("pill");
  });

  it("outro valor de origem é rejeitado pelo strict", async () => {
    const res = await POST(
      req({
        messages: [{ role: "user", content: "oi" }],
        origem: "digitado",
      })
    );
    expect(res.status).toBe(400);
    // malformado não gasta slot nem telemetria
    expect(m.contextoELimiteIa).not.toHaveBeenCalled();
    expect(m.rpc).not.toHaveBeenCalled();
  });

  it("sem origem o args do 'resposta' não carrega a chave", async () => {
    await lerStream(await POST(req()));
    const resposta = chamadasLote()[0][1].p_eventos.find(
      (e) => e.tool === "resposta"
    )!;
    // o envio digitado não suja o jsonb com "origem": null — a chave só
    // existe quando a pill mandou
    expect(resposta.args).not.toHaveProperty("origem");
  });
});
