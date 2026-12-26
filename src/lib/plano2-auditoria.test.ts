import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  avaliacaoCobreNumero,
  avaliacoesPendentesPorSessao,
  coberturaDoRegistro,
  encontrosDaSessao,
  gradeCombinada,
  passosCobertosCandidatos,
  recessosAlterados,
  sessaoJaAplicada,
  toDateStr,
} from "./ciclo";
import { escopoDaProposta, montarPlanoEmDia } from "./plano-em-dia";
import { planoContestavel } from "./plano-combinado";
import { sessaoGrupoDaSessao } from "./registro-contexto";
import { relerPlanoPropostoDeMembro } from "./notificar";
import { IA_TOOLS } from "./ia/tools";
import type {
  CicloEvento,
  Disponibilidade,
  Dupla,
  DuplaPlano,
  DuplaRecesso,
  Encontro,
  EncontroStatus,
  Notificacao,
} from "./types";
import type { PassoGuia } from "./ciclo";
import { comDecisoesRecesso } from "./plano-servico";

// ---------- mocks da fatia actions-plano (0245) ----------
// As describes do fim do arquivo chamam combinarPlano/responderPlano de
// verdade — só as fronteiras de infra são stubbed (supabase da sessão,
// queries, contextoPlano, e-mail, eventos de produto, demo). As suítes
// acima não importam actions-plano: os módulos que elas usam seguem
// reais e os mocks só trocam o que é chamado por elas.
const mPlano = vi.hoisted(() => ({
  rpc: vi.fn(),
  contextoPlano: vi.fn(),
  getCicloEventos: vi.fn(),
  getDupla: vi.fn(),
  enviarEmails: vi.fn(),
  emitirEvento: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  updateTag: vi.fn(),
  refresh: vi.fn(),
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
  unstable_cache: (f: unknown) => f,
}));
// Nos módulos de domínio o vi.mock é sempre importOriginal + override:
// o vitest embrulha o mock num Proxy que LANÇA quando um export ausente
// é lido — e o grafo real (ia/tools, plano-servico, relatorios/*) importa
// dezenas de nomes de ./queries, ./email e cia que o teste nunca chama.
vi.mock("@/lib/supabase/server", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/supabase/server")>();
  return { ...real, createClient: async () => ({ rpc: mPlano.rpc }) };
});
vi.mock("@/lib/queries", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/queries")>();
  return {
    ...real,
    getCicloEventos: mPlano.getCicloEventos,
    getDupla: mPlano.getDupla,
  };
});
vi.mock("@/lib/demo/mode", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/demo/mode")>();
  return { ...real, demoAtivo: async () => false, demoRole: async () => null };
});
// Único consumidor de "./actions" no grafo é a própria actions-plano —
// o mock parcial cobre o único nome que ela lê.
vi.mock("@/lib/actions", () => ({
  disponibilidadesDaDupla: vi.fn(async () => ({ mentor: null, jovem: null })),
}));
vi.mock("@/lib/email", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/email")>();
  return { ...real, enviarEmailsIndividuais: mPlano.enviarEmails };
});
vi.mock("@/lib/produto-eventos-server", async (importOriginal) => {
  const real =
    await importOriginal<typeof import("@/lib/produto-eventos-server")>();
  return { ...real, emitirProdutoEvento: mPlano.emitirEvento };
});
vi.mock("@/lib/plano-servico", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/plano-servico")>();
  return { ...real, contextoPlano: mPlano.contextoPlano };
});

const {
  aplicarPassoPlano,
  aplicarSessaoPlano,
  combinarPlano,
  responderPlano,
  responderPlanoComRecesso,
  simularPlano,
} = await import("./actions-plano");

// Relógio fixo: segunda-feira 12/01/2026 — todas as datas derivam dela.
const HOJE = new Date("2026-01-12T12:00:00Z");
const CRON = "cron-t1";

let seq = 0;
const ev = (
  tipo: CicloEvento["tipo"],
  data: string | null,
  extra: Partial<CicloEvento> = {}
): CicloEvento => ({
  id: `ev-${tipo}-${extra.numero ?? "x"}-${++seq}`,
  cronograma_id: CRON,
  tipo,
  numero: tipo === "encontro" ? (extra.numero ?? null) : null,
  data,
  data_fim: extra.data_fim ?? null,
  status: "pendente",
  observacao: null,
  ordem: seq,
  titulo: extra.titulo ?? `Evento ${extra.numero ?? seq}`,
  fase: null,
  instrumentos: [],
  ...extra,
});

const enc = (
  numero: number,
  over: Partial<Encontro> = {}
): Encontro =>
  ({
    id: `enc-${numero}-${++seq}`,
    dupla_id: "d-1",
    numero,
    data_hora: null,
    realizado_em: null,
    duracao_min: 60,
    status: "agendado" as EncontroStatus,
    origem: "plataforma",
    link: null,
    motivo_reagendamento: null,
    ...over,
  }) as Encontro;

const dupla = (over: Partial<Dupla> = {}): Dupla =>
  ({
    id: "d-1",
    turma: "T1",
    cronograma_id: CRON,
    status: "ativa",
    iniciada_em: "2025-12-01",
    trilha: "dpp",
    demanda: null,
    solicitacao_id: null,
    mentor: { id: "m-1" },
    mentorado: { id: "j-1" },
    supervisor: null,
    encontros: [],
    encaminhamentos: [],
    recessos: [],
    ...over,
  }) as Dupla;

const guia = (nums: number[]): PassoGuia[] =>
  nums.map((n) => ({
    id: `pg-${n}`,
    numero: n,
    titulo: `Passo ${n}`,
    data: null,
    fase: null,
    instrumentos: [],
  }));

const grid = (celulas: { dia: Disponibilidade["celulas"][number]["dia"]; periodo: Disponibilidade["celulas"][number]["periodo"] }[]): Disponibilidade => ({
  celulas,
});

describe("avaliação única por sessão (P0 — 018/0230)", () => {
  const membros = (sessaoId = "sess-1") => [
    enc(14, {
      status: "realizado",
      realizado_em: "2026-01-05T20:00:00Z",
      sessao_id: sessaoId,
    }),
    enc(15, { sessao_id: sessaoId }),
    enc(16, { sessao_id: sessaoId }),
  ];

  it("o grupo vira UMA pendência ancorada no menor número", () => {
    const out = avaliacoesPendentesPorSessao(membros(), []);
    expect(out).toHaveLength(1);
    expect(out[0].encontro.numero).toBe(14);
    expect(out[0].sessao).toEqual([14, 15, 16]);
  });

  it("avaliação na âncora encerra o grupo inteiro", () => {
    const m = membros();
    const out = avaliacoesPendentesPorSessao(m, [
      { encontro_id: m[0].id, dupla_id: "d-1", cobertura: [14, 15, 16] },
    ]);
    expect(out).toEqual([]);
  });

  it("avaliação num membro NÃO âncora também encerra — o sessao_id do grupo vale", () => {
    const m = membros();
    const out = avaliacoesPendentesPorSessao(m, [
      { encontro_id: m[2].id, dupla_id: "d-1" },
    ]);
    expect(out).toEqual([]);
  });

  it("cobertura por números prova a avaliação mesmo sem sessao_id na row", () => {
    const m = membros(null as unknown as string).map((e) => ({
      ...e,
      sessao_id: null,
    }));
    const out = avaliacoesPendentesPorSessao(m, [
      { encontro_id: m[0].id, dupla_id: "d-1", cobertura: [14, 15, 16] },
    ]);
    expect(out).toEqual([]);
  });

  it("grupo sem realizado não pede avaliação", () => {
    const out = avaliacoesPendentesPorSessao(
      [enc(14, { sessao_id: "s" }), enc(15, { sessao_id: "s" })],
      []
    );
    expect(out).toEqual([]);
  });

  it("rows avulsas (sem sessao_id) seguem uma pendência por row", () => {
    const out = avaliacoesPendentesPorSessao(
      [
        enc(14, { status: "realizado", realizado_em: "2026-01-05T20:00:00Z" }),
        enc(15, { status: "realizado", realizado_em: "2026-01-07T20:00:00Z" }),
      ],
      []
    );
    expect(out.map((o) => o.encontro.numero)).toEqual([14, 15]);
    expect(out.every((o) => o.sessao.length === 1)).toBe(true);
  });
});

describe("âncora e cobertura da avaliação (P0)", () => {
  it("encontrosDaSessao devolve o grupo ordenado — o primeiro é a âncora", () => {
    const m = [
      enc(15, { sessao_id: "s" }),
      enc(14, { sessao_id: "s" }),
      enc(16, { sessao_id: "s" }),
    ];
    expect(encontrosDaSessao(m[1], m).map((e) => e.numero)).toEqual([14, 15, 16]);
    expect(encontrosDaSessao(enc(20), [enc(20)])).toHaveLength(1);
  });

  it("avaliacaoCobreNumero: a âncora e cada número da cobertura contam", () => {
    const a = { encontro_id: "enc-14", cobertura: [14, 15, 16] };
    expect(avaliacaoCobreNumero(a, { id: "enc-14", numero: 14 })).toBe(true);
    expect(avaliacaoCobreNumero(a, { id: "enc-16", numero: 16 })).toBe(true);
    expect(avaliacaoCobreNumero(a, { id: "enc-17", numero: 17 })).toBe(false);
    expect(avaliacaoCobreNumero(null, { id: "enc-14", numero: 14 })).toBe(false);
  });
});

describe("coberturaDoRegistro — derivação atômica (P1-1)", () => {
  it("âncora nunca aparece na própria cobertura", () => {
    expect(coberturaDoRegistro(14, 14, [15, 16])).toEqual([15, 16]);
  });
  it("o próprio encontro postado entra quando NÃO é a âncora", () => {
    expect(coberturaDoRegistro(14, 15, [16])).toEqual([15, 16]);
  });
  it("deduplica, ordena e ignora repetição da âncora", () => {
    expect(coberturaDoRegistro(14, 16, [15, 16, 14, 15])).toEqual([15, 16]);
  });
  it("sessão simples grava vazio — nada vira promessa", () => {
    expect(coberturaDoRegistro(14, 14, [])).toEqual([]);
  });
});

describe("registro em sessão planejada — grupo fechado (P1-2)", () => {
  const passos = guia([14, 15, 16, 17]);
  it("sessaoGrupoDaSessao devolve os outros membros em ordem, com título do guia", () => {
    const d = dupla({
      encontros: [
        enc(14, { sessao_id: "s" }),
        enc(16, { sessao_id: "s" }),
        enc(15, { sessao_id: "s" }),
        enc(17),
      ],
    });
    expect(
      sessaoGrupoDaSessao({ dupla: d, encontroId: d.encontros[0].id, passos })
    ).toEqual([
      { numero: 15, titulo: "Passo 15" },
      { numero: 16, titulo: "Passo 16" },
    ]);
  });
  it("fora de sessão e na trilha especialista não há grupo", () => {
    const d = dupla({ encontros: [enc(14)] });
    expect(
      sessaoGrupoDaSessao({ dupla: d, encontroId: d.encontros[0].id, passos })
    ).toBeNull();
    const esp = dupla({
      trilha: "especialista",
      encontros: [enc(1, { sessao_id: "s" }), enc(2, { sessao_id: "s" })],
    });
    expect(
      sessaoGrupoDaSessao({ dupla: esp, encontroId: esp.encontros[0].id, passos: [] })
    ).toBeNull();
  });
  it("row de OUTRO grupo não é candidata de cobertura — nem na tela", () => {
    const encontros = [
      enc(14, { sessao_id: "sess-A" }),
      enc(15, {
        sessao_id: "sess-B",
        data_hora: "2026-01-08T19:00:00Z",
      }),
      enc(16, { data_hora: "2026-01-08T19:00:00Z" }),
    ];
    const cand = passosCobertosCandidatos(
      passos,
      encontros,
      14,
      HOJE,
      "sess-A"
    ).map((p) => p.numero);
    // 15 (outro grupo) fica de fora; 16 (agendado vencido, sem sessão) entra
    expect(cand).toEqual([16]);
  });
});

describe("Liza — ritmo livre e aceite único (P1-3)", () => {
  const schema = IA_TOOLS.plano_propor.schema;
  it("ritmo acima de 7 é válido — o produto não impõe teto", () => {
    expect(
      schema.safeParse({ dupla_id: crypto.randomUUID(), ritmo: 10 }).success
    ).toBe(true);
  });
  it("o piso segue: zero e negativo falham", () => {
    const id = crypto.randomUUID();
    expect(schema.safeParse({ dupla_id: id, ritmo: 0 }).success).toBe(false);
    expect(schema.safeParse({ dupla_id: id, ritmo: -2 }).success).toBe(false);
    expect(schema.safeParse({ dupla_id: id, ritmo: 1.5 }).success).toBe(false);
  });
  it("omitir o ritmo usa o mais leve que fecha", () => {
    expect(schema.safeParse({ dupla_id: crypto.randomUUID() }).success).toBe(
      true
    );
  });
  it("a descrição ensina aceite ÚNICO e ritmo sem teto — nunca bilateral nem 1 a 7", () => {
    const d = IA_TOOLS.plano_propor.descricao;
    expect(d).toContain("ÚNICO");
    expect(d).not.toContain("1 a 7");
    expect(d).not.toMatch(/dois lados/i);
    expect(IA_TOOLS.plano_responder.descricao).toContain("ÚNICO");
  });

  it("aceite único na superfície inteira — descrições e o card da Liza (527)", () => {
    // a régua do aceite é ÚNICA (0225): nenhuma tool do plano promete o
    // contrato bilateral nem a copy do CardPlano diz "aceite dos dois"
    for (const n of [
      "plano_propor",
      "plano_responder",
      "declarar_recesso",
    ] as const) {
      const d = IA_TOOLS[n].descricao;
      expect(d, `descricao de ${n}`).not.toMatch(
        /aceite dos dois|dos dois lados/i
      );
    }
    // o card é tsx — o guard lê a fonte como o materiais-anel faz
    const cards = readFileSync(
      path.join(process.cwd(), "src/components/assistente-cards.tsx"),
      "utf8"
    );
    expect(cards).not.toMatch(/aceite dos dois|dos dois lados/i);
    // e o tipo espelha o contrato novo, não a era 0224
    const types = readFileSync(
      path.join(process.cwd(), "src/lib/types.ts"),
      "utf8"
    );
    expect(types).not.toMatch(/só sai de `?proposto`? com os dois/i);
  });
});

describe('CTA "Combinar o plano" gateado pelo planner (P1-4)', () => {
  it("backlog com limbo e nao_aconteceu gera passos agendáveis — a régua do CTA", () => {
    // rows: 14 nao_aconteceu (remarca a mesma), 15 agendado vencido sem
    // registro (limbo), 16 sem row (devido) — o gate antigo por numerosRetro
    // só contava o 16 e escondia o CTA com backlog real
    const r = montarPlanoEmDia({
      dupla: dupla({
        encontros: [
          enc(14, {
            status: "nao_aconteceu",
            data_hora: "2026-01-05T19:00:00Z",
          }),
          enc(15, {
            status: "agendado",
            data_hora: "2026-01-07T19:00:00Z",
          }),
        ],
      }),
      eventos: [
        ev("encontro", "2026-01-05", { numero: 14 }),
        ev("encontro", "2026-01-07", { numero: 15 }),
        ev("encontro", "2026-01-09", { numero: 16 }),
        ev("evento_encerramento", "2026-02-20"),
      ],
      hoje: HOJE,
    });
    expect(r.aplicavel).toBe(true);
    if (!r.aplicavel) return;
    // o limbo derruba o emDia pela pendência de registro e os devidos
    // (nao_aconteceu remarca a mesma row, o sem row agenda) somam os
    // 2 passos que o gate pede — backlog que o numerosRetro não via
    expect(r.emDia).toBe(false);
    expect(r.pendenciasRegistro.map((p) => p.numero)).toEqual([15]);
    const agendaveis = r.passos.filter((p) => p.acao !== "travado");
    expect(agendaveis.length).toBeGreaterThanOrEqual(2);
    expect(agendaveis.map((p) => p.numero)).toEqual(
      expect.arrayContaining([14, 16])
    );
  });

  it("dupla em dia não acende o CTA", () => {
    const r = montarPlanoEmDia({
      dupla: dupla(),
      eventos: [
        ev("encontro", "2026-01-14", { numero: 14 }),
        ev("evento_encerramento", "2026-02-20"),
      ],
      hoje: HOJE,
    });
    expect(r.aplicavel).toBe(true);
    if (!r.aplicavel) return;
    expect(r.emDia).toBe(true);
  });
});

describe("recessosAlterados — autoria preservada (P1-5/9)", () => {
  const vigentes = [
    { ciclo_evento_id: "ev-a", usa: true },
    { ciclo_evento_id: "ev-b", usa: false },
  ];
  it("só viaja o que MUDOU — regravar igual roubaria o declarado_por", () => {
    const mudaram = recessosAlterados(vigentes, [
      { cicloEventoId: "ev-a", usa: true },
      { cicloEventoId: "ev-b", usa: true },
      { cicloEventoId: "ev-c", usa: false },
    ]);
    expect(mudaram.map((d) => d.cicloEventoId)).toEqual(["ev-b", "ev-c"]);
  });
  it("nada mudou, nada viaja — nem upsert cego", () => {
    expect(
      recessosAlterados(vigentes, [
        { cicloEventoId: "ev-a", usa: true },
        { cicloEventoId: "ev-b", usa: false },
      ])
    ).toEqual([]);
  });
});

describe("gradeCombinada — um lado só não é 'em comum' (P1-7)", () => {
  const segNoite = grid([{ dia: "seg", periodo: "noite" }]);
  const segNoiteETerManha = grid([
    { dia: "seg", periodo: "noite" },
    { dia: "ter", periodo: "manha" },
  ]);
  it("dois lados marcaram: devolve a interseção real", () => {
    const g = gradeCombinada(segNoiteETerManha, segNoite);
    expect(g?.celulas).toEqual([{ dia: "seg", periodo: "noite" }]);
  });
  it("um lado só: null — a simulação roda sem grade até o outro chegar", () => {
    expect(gradeCombinada(segNoite, null)).toBeNull();
    expect(gradeCombinada(null, segNoite)).toBeNull();
    expect(gradeCombinada(segNoite, { celulas: [] })).toBeNull();
    expect(gradeCombinada(null, null)).toBeNull();
  });
  it("dois lados sem sobreposição: null também (sem encaixe real)", () => {
    expect(
      gradeCombinada(segNoite, grid([{ dia: "ter", periodo: "manha" }]))
    ).toBeNull();
  });
});

describe("planoContestavel — janela de contestação (P1-8)", () => {
  const escopo = [{ numero: 14 }, { numero: 15 }, { numero: 16 }];
  it("enquanto nenhum passo do escopo aconteceu, contesta", () => {
    expect(planoContestavel(escopo, [10, 11])).toBe(true);
    expect(planoContestavel(escopo, [])).toBe(true);
  });
  it("o primeiro realizado do escopo fecha a janela — o botão some junto", () => {
    expect(planoContestavel(escopo, [15])).toBe(false);
  });
  it("sem escopo lido não bloqueia — a RPC decide de qualquer jeito", () => {
    expect(planoContestavel(null, [15])).toBe(true);
    expect(planoContestavel(undefined, [15])).toBe(true);
  });
});

describe("sessaoJaAplicada — aplicação idempotente por grupo (P1-10)", () => {
  const rows = [
    enc(14, { sessao_id: "s-1", data_hora: "2026-01-20T19:00:00Z" }),
    enc(15, { sessao_id: "s-1", data_hora: "2026-01-20T19:00:00Z" }),
    enc(16, { sessao_id: "s-1", data_hora: "2026-01-20T19:00:00Z" }),
  ];
  it("mesmo grupo, mesma data: retry puro, devolve a existente", () => {
    expect(
      sessaoJaAplicada(rows, [14, 15, 16], "2026-01-20T19:00:00Z")
    ).toBe("mesma");
  });
  it("subgrupo da sessão aplicada também é retry", () => {
    expect(sessaoJaAplicada(rows, [14, 15], "2026-01-20T19:00:00Z")).toBe(
      "mesma"
    );
  });
  it("mesma sessão, outra data pedida: recusa — a RPC remintaria o sessao_id", () => {
    expect(
      sessaoJaAplicada(rows, [14, 15, 16], "2026-01-21T19:00:00Z")
    ).toBe("outra_data");
  });
  it("aplicação parcial ou sessões mistas não é 'já aplicada'", () => {
    expect(
      sessaoJaAplicada(
        [
          enc(14, { sessao_id: "s-1" }),
          enc(15, { sessao_id: "s-2" }),
          enc(16, { sessao_id: "s-1" }),
        ],
        [14, 15, 16],
        "2026-01-20T19:00:00Z"
      )
    ).toBeNull();
    expect(
      sessaoJaAplicada(
        [enc(14, { sessao_id: "s-1" }), enc(15), enc(16, { sessao_id: "s-1" })],
        [14, 15, 16],
        "2026-01-20T19:00:00Z"
      )
    ).toBeNull();
  });
  it("grupo ainda não aplicado: null — segue pra RPC", () => {
    expect(
      sessaoJaAplicada([enc(14), enc(15)], [14, 15], "2026-01-20T19:00:00Z")
    ).toBeNull();
  });
});

describe("relerPlanoPropostoDeMembro — 'Fulano combinou' (P1-6)", () => {
  const notif = (over: Partial<Notificacao> = {}): Notificacao => ({
    id: `n-${++seq}`,
    tipo: "plano_proposto",
    titulo: 'Novo plano "ficar em dia" pra você responder',
    corpo: "A equipe propôs um plano. Responda.",
    href: "/plano",
    lida_em: null,
    created_at: "2026-01-10T10:00:00Z",
    created_by: null,
    ...over,
  });

  const supaJovem = (linhas: unknown[]) =>
    ({
      from: (tabela: string) => ({
        select: () =>
          tabela === "jovem_duplas"
            ? Promise.resolve({ data: linhas })
            : Promise.resolve({ data: [] }),
      }),
    }) as unknown as Parameters<typeof relerPlanoPropostoDeMembro>[0];

  const supaMentor = (linhas: unknown[]) =>
    ({
      from: () => ({
        select: () => ({
          eq: () => Promise.resolve({ data: linhas }),
        }),
      }),
    }) as unknown as Parameters<typeof relerPlanoPropostoDeMembro>[0];

  it("proposta do mentor vira 'Fulano combinou' na tela do jovem", async () => {
    const out = await relerPlanoPropostoDeMembro(
      supaJovem([
        {
          mentor_id: "m-1",
          mentor_nome: "Ana Beatriz Souza",
          mentor_nome_social: null,
        },
      ]),
      { id: "j-1", role: "mentorado" },
      [notif({ created_by: "m-1" })]
    );
    expect(out[0].titulo).toBe('Plano "ficar em dia" valendo');
    expect(out[0].corpo).toContain("Ana combinou o plano");
  });

  it("proposta da equipe (created_by de staff) segue com a copy original", async () => {
    const original = notif({ created_by: "staff-9" });
    const out = await relerPlanoPropostoDeMembro(
      supaJovem([
        { mentor_id: "m-1", mentor_nome: "Ana", mentor_nome_social: null },
      ]),
      { id: "j-1", role: "mentorado" },
      [original]
    );
    expect(out[0]).toBe(original);
  });

  it("o mentor vê a proposta do jovem pelo profile_id embutido — objeto ou array", async () => {
    for (const embed of [
      { profile_id: "j-1", nome: "João Pedro", nome_social: null },
      [{ profile_id: "j-1", nome: "João Pedro", nome_social: "JP" }],
    ]) {
      const out = await relerPlanoPropostoDeMembro(
        supaMentor([{ mentorado: embed }]),
        { id: "m-1", role: "mentor_dpp" },
        [notif({ created_by: "j-1" })]
      );
      expect(out[0].titulo).toBe('Plano "ficar em dia" valendo');
      expect(out[0].corpo).toMatch(/João|JP combinou o plano/);
    }
  });

  it("sem notificação plano_proposto nem consulta o banco", async () => {
    let consultou = false;
    const supa = {
      from: () => {
        consultou = true;
        return { select: () => Promise.resolve({ data: [] }) };
      },
    } as unknown as Parameters<typeof relerPlanoPropostoDeMembro>[0];
    const out = await relerPlanoPropostoDeMembro(
      supa,
      { id: "m-1", role: "mentor_dpp" },
      [notif({ tipo: "comunicado" })]
    );
    expect(consultou).toBe(false);
    expect(out).toHaveLength(1);
  });
});

// ---------- proposta com suposição de recesso (0245) ----------
// Contrato: a EQUIPE nunca declara recesso — suposições viajam no escopo
// com origem "proposta", a RPC carimba escopo.assumido e o e-mail avisa o
// que foi assumido. A DUPLA declara de verdade (origem "dupla") e o aceite
// grava as respostas pendentes via p_decisoes da plano_responder — sem
// declarar_recesso quando a data não muda.

const AGORA_0245 = new Date("2026-01-12T12:00:00-03:00"); // seg — toDateStr dá 2026-01-12
const REC_0245 = "ev-recesso-0245";
const REC_FORA_0245 = "ev-recesso-fora-0245";

// dois devidos + um recesso pendente à frente: a caminhada cobre o 1º em
// 13/01 (o cursor abre em hoje+1) e o 2º na semana seguinte — alvo > hoje
// faz o plano fechar (estado "recuperacao"), o recesso segue sem resposta.
const eventos0245: CicloEvento[] = [
  ev("encontro", "2026-01-05", { numero: 1, titulo: "Encontro 1" }),
  ev("encontro", "2026-01-07", { numero: 2, titulo: "Encontro 2" }),
  ev("recesso", "2026-02-02", {
    id: REC_0245,
    data_fim: "2026-02-06",
    titulo: "Recesso de férias",
  }),
  ev("evento_encerramento", "2026-12-01", { titulo: "Encerramento" }),
  // depois do encerramento: nunca cruza a janela do plano, que termina no
  // encerramento — fixture da 0246 pra provar o descarte no escopo/aceite
  ev("recesso", "2026-12-10", {
    id: REC_FORA_0245,
    data_fim: "2026-12-15",
    titulo: "Recesso fora da janela",
  }),
];

const recessoRow0245 = (usa: boolean, evento = REC_0245): DuplaRecesso => ({
  id: `rec-row-${evento}`,
  dupla_id: "d-1",
  ciclo_evento_id: evento,
  usa,
  declarado_por: "m-1",
  declarado_em: "2026-01-05T12:00:00Z",
});

const ctxPlano0245 = (lado: "mentor" | "mentorado" | "staff", d: Dupla) => ({
  ok: true as const,
  lado,
  dupla: d,
  eventos: eventos0245,
  gradeMentor: null,
  gradeJovem: null,
  combinada: null,
  diasComuns: 0,
  emails: { mentor: "mentor@realiza.test", jovem: "jovem@realiza.test" },
});

const planoVivo0245 = (
  id: string,
  escopo: DuplaPlano["escopo"],
  over: Partial<DuplaPlano> = {}
): DuplaPlano => ({
  id,
  dupla_id: "d-1",
  status: "proposto",
  escopo,
  versao: 1,
  proposto_por: "staff-1",
  proposto_via: "app",
  aprovado_por: null,
  aprovado_lado: null,
  aprovado_em: null,
  contestado_por: null,
  contestado_motivo: null,
  contestado_em: null,
  expira_em: "2026-02-01",
  concluido_em: null,
  created_at: "2026-01-12T00:00:00Z",
  updated_at: "2026-01-12T00:00:00Z",
  ...over,
});

const chamadasRpc0245 = (fn: string) =>
  mPlano.rpc.mock.calls.filter((c) => c[0] === fn).map((c) => c[1]);

const htmlAviso0245 = () =>
  (mPlano.enviarEmails.mock.calls[0]?.[0].mensagens ?? [])
    .map((m: { html: string }) => m.html)
    .join("\n");

describe("combinarPlano — proposta da equipe com suposição (0245)", () => {
  beforeEach(() => {
    vi.setSystemTime(AGORA_0245);
    mPlano.rpc.mockReset().mockResolvedValue({ data: {}, error: null });
    mPlano.contextoPlano.mockReset();
    mPlano.getCicloEventos.mockReset().mockResolvedValue(eventos0245);
    mPlano.getDupla.mockReset().mockResolvedValue(null);
    mPlano.enviarEmails
      .mockReset()
      .mockResolvedValue({ enviados: 2, falhas: [] });
    mPlano.emitirEvento.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => vi.useRealTimers());

  it("pendente vira suposição 'proposta' usa=true — staff nunca declara recesso", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      ctxPlano0245("staff", dupla({ recessos: [] }))
    );
    const r = await combinarPlano("d-1", { ritmo: 1 });
    expect(r).toMatchObject({ ok: true });
    expect(chamadasRpc0245("declarar_recesso")).toHaveLength(0);
    const propor = chamadasRpc0245("plano_propor");
    expect(propor).toHaveLength(1);
    const escopo = propor[0].p_escopo as DuplaPlano["escopo"];
    expect(escopo.decisoes?.recessos).toEqual([
      { cicloEventoId: REC_0245, usa: true, origem: "proposta" },
    ]);
    // e-mail avisa o que foi assumido + CTA de revisão
    const html = htmlAviso0245();
    expect(html).toContain(
      "A proposta considera pausa no recesso; confirme ou troque antes de aceitar."
    );
    expect(html).toContain("Revisar o plano");
    expect(mPlano.emitirEvento.mock.calls[0][1].meta).toMatchObject({
      assumido: true,
    });
  });

  it("suposição usa=false da equipe destrava o recesso e o e-mail diz 'seguir'", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      ctxPlano0245("staff", dupla({ recessos: [] }))
    );
    const r = await combinarPlano("d-1", {
      ritmo: 1,
      decisoes: [{ cicloEventoId: REC_0245, usa: false }],
    });
    expect(r).toMatchObject({ ok: true });
    expect(chamadasRpc0245("declarar_recesso")).toHaveLength(0);
    const escopo = chamadasRpc0245("plano_propor")[0]
      .p_escopo as DuplaPlano["escopo"];
    expect(escopo.decisoes?.recessos).toEqual([
      { cicloEventoId: REC_0245, usa: false, origem: "proposta" },
    ]);
    expect(htmlAviso0245()).toContain("seguir no recesso");
    expect(mPlano.emitirEvento.mock.calls[0][1].meta).toMatchObject({
      assumido: true,
    });
  });

  it("resposta que repete a vigente viaja como 'dupla' — sem suposição nem carimbo", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      ctxPlano0245("staff", dupla({ recessos: [recessoRow0245(true)] }))
    );
    const r = await combinarPlano("d-1", {
      ritmo: 1,
      decisoes: [{ cicloEventoId: REC_0245, usa: true }],
    });
    expect(r).toMatchObject({ ok: true });
    expect(chamadasRpc0245("declarar_recesso")).toHaveLength(0);
    const escopo = chamadasRpc0245("plano_propor")[0]
      .p_escopo as DuplaPlano["escopo"];
    expect(escopo.decisoes?.recessos).toEqual([
      { cicloEventoId: REC_0245, usa: true, origem: "dupla" },
    ]);
    const html = htmlAviso0245();
    expect(html).not.toContain("considera");
    expect(html).toContain("Abrir o Realiza");
    expect(mPlano.emitirEvento.mock.calls[0][1].meta).toMatchObject({
      assumido: false,
    });
  });

  it("a equipe não troca a resposta já declarada pela dupla", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      ctxPlano0245("staff", dupla({ recessos: [recessoRow0245(true)] }))
    );
    const r = await combinarPlano("d-1", {
      ritmo: 1,
      decisoes: [{ cicloEventoId: REC_0245, usa: false }],
    });
    expect(r).toMatchObject({ error: expect.stringContaining("já decidiu") });
    expect(mPlano.rpc).not.toHaveBeenCalled();
    expect(mPlano.enviarEmails).not.toHaveBeenCalled();
  });

  it("0246: suposição de recesso fora da janela é descartada do escopo", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      ctxPlano0245("staff", dupla({ recessos: [] }))
    );
    const r = await combinarPlano("d-1", {
      ritmo: 1,
      decisoes: [
        { cicloEventoId: REC_0245, usa: false },
        { cicloEventoId: REC_FORA_0245, usa: false },
      ],
    });
    expect(r).toMatchObject({ ok: true });
    const escopo = chamadasRpc0245("plano_propor")[0]
      .p_escopo as DuplaPlano["escopo"];
    expect(escopo.decisoes?.recessos).toEqual([
      { cicloEventoId: REC_0245, usa: false, origem: "proposta" },
    ]);
  });

  it("0246: divergência fora da janela não bloqueia nem vira decisão do plano", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      ctxPlano0245(
        "staff",
        dupla({
          recessos: [
            recessoRow0245(true),
            recessoRow0245(true, REC_FORA_0245),
          ],
        })
      )
    );
    const r = await combinarPlano("d-1", {
      ritmo: 1,
      decisoes: [
        { cicloEventoId: REC_0245, usa: true },
        { cicloEventoId: REC_FORA_0245, usa: false },
      ],
    });
    expect(r).toMatchObject({ ok: true });
    const escopo = chamadasRpc0245("plano_propor")[0]
      .p_escopo as DuplaPlano["escopo"];
    expect(escopo.decisoes?.recessos).toEqual([
      { cicloEventoId: REC_0245, usa: true, origem: "dupla" },
    ]);
  });
});

describe("combinarPlano — proposta da dupla (0245)", () => {
  beforeEach(() => {
    vi.setSystemTime(AGORA_0245);
    mPlano.rpc.mockReset().mockResolvedValue({ data: {}, error: null });
    mPlano.contextoPlano.mockReset();
    mPlano.getCicloEventos.mockReset().mockResolvedValue(eventos0245);
    mPlano.getDupla.mockReset().mockResolvedValue(null);
    mPlano.enviarEmails
      .mockReset()
      .mockResolvedValue({ enviados: 2, falhas: [] });
    mPlano.emitirEvento.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => vi.useRealTimers());

  it("a dupla declara de verdade e a decisão viaja com origem 'dupla'", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      ctxPlano0245("mentor", dupla({ recessos: [] }))
    );
    const r = await combinarPlano("d-1", {
      ritmo: 1,
      decisoes: [{ cicloEventoId: REC_0245, usa: false }],
    });
    expect(r).toMatchObject({ ok: true });
    const decl = chamadasRpc0245("declarar_recesso");
    expect(decl).toHaveLength(1);
    expect(decl[0]).toMatchObject({
      p_dupla: "d-1",
      p_evento: REC_0245,
      p_usa: false,
    });
    const escopo = chamadasRpc0245("plano_propor")[0]
      .p_escopo as DuplaPlano["escopo"];
    expect(escopo.decisoes?.recessos).toEqual([
      { cicloEventoId: REC_0245, usa: false, origem: "dupla" },
    ]);
    // sem suposição: e-mail é o aviso comum e assumido=false
    expect(htmlAviso0245()).toContain("Abrir o Realiza");
    expect(mPlano.emitirEvento.mock.calls[0][1].meta).toMatchObject({
      assumido: false,
    });
  });
});

describe("responderPlano — p_decisoes no aceite (0245)", () => {
  beforeEach(() => {
    vi.setSystemTime(AGORA_0245);
    mPlano.rpc.mockReset().mockResolvedValue({ data: {}, error: null });
    mPlano.contextoPlano.mockReset();
    mPlano.enviarEmails
      .mockReset()
      .mockResolvedValue({ enviados: 2, falhas: [] });
    mPlano.emitirEvento.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => vi.useRealTimers());

  it("encaminha as respostas sem a marca origem — a RPC persiste com a autoria de quem aceitou", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      ctxPlano0245("mentor", dupla({ recessos: [] }))
    );
    const r = await responderPlano("pl-1", "aceitar", undefined, "d-1", [
      { cicloEventoId: REC_0245, usa: true, origem: "proposta" },
    ]);
    expect(r).toMatchObject({ ok: true });
    const resp = chamadasRpc0245("plano_responder");
    expect(resp).toHaveLength(1);
    expect(resp[0]).toEqual({
      p_plano: "pl-1",
      p_acao: "aceitar",
      p_motivo: null,
      p_decisoes: [{ cicloEventoId: REC_0245, usa: true }],
    });
  });

  it("sem decisões o payload é exatamente o de antes — sem p_decisoes", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      ctxPlano0245("mentor", dupla({ recessos: [] }))
    );
    await responderPlano("pl-1", "aceitar", undefined, "d-1");
    const resp = chamadasRpc0245("plano_responder");
    expect(resp).toHaveLength(1);
    expect(resp[0]).toEqual({
      p_plano: "pl-1",
      p_acao: "aceitar",
      p_motivo: null,
    });
    expect("p_decisoes" in resp[0]).toBe(false);
  });

  it("o e-mail de plano sai no aceite e não sai ao contestar", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      ctxPlano0245("mentor", dupla({ recessos: [] }))
    );
    await responderPlano("pl-1", "contestar", undefined, "d-1");
    expect(mPlano.enviarEmails).not.toHaveBeenCalled();
    await responderPlano("pl-1", "aceitar", undefined, "d-1");
    expect(mPlano.enviarEmails).toHaveBeenCalledTimes(1);
  });
});

describe("responderPlanoComRecesso — aceite confirma a suposição (0245)", () => {
  beforeEach(() => {
    vi.setSystemTime(AGORA_0245);
    mPlano.rpc.mockReset().mockResolvedValue({ data: {}, error: null });
    mPlano.contextoPlano.mockReset();
    mPlano.getCicloEventos.mockReset().mockResolvedValue(eventos0245);
    mPlano.enviarEmails
      .mockReset()
      .mockResolvedValue({ enviados: 2, falhas: [] });
    mPlano.emitirEvento.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => vi.useRealTimers());

  it("decisão que não muda data: aceite puro — p_decisoes viaja, nada de declarar/substituir", async () => {
    const decisoes = [
      { cicloEventoId: REC_0245, usa: true },
      // 0246: entrada fora da janela é descartada antes da simulação e do
      // p_decisoes — não vira efeito colateral do aceite
      { cicloEventoId: REC_FORA_0245, usa: false },
    ];
    // escopo gravado = a mesma simulação que a action refaz → mesmaDatas
    const sim = montarPlanoEmDia({
      dupla: comDecisoesRecesso(dupla({ recessos: [] }), decisoes),
      eventos: eventos0245,
      ritmo: 1,
      hoje: AGORA_0245,
    });
    if (!sim.aplicavel || sim.dataRecuperacao == null)
      throw new Error("fixture inválido: simulação não fecha");
    const e = escopoDaProposta(sim, toDateStr(AGORA_0245));
    if ("erro" in e) throw new Error(e.erro);
    const planoVivo = planoVivo0245("pl-1", {
      ...e.escopo,
      decisoes: {
        recessos: [
          { cicloEventoId: REC_0245, usa: true, origem: "proposta" },
        ],
        sem_grade: false,
      },
      assumido: true,
    });
    mPlano.contextoPlano.mockResolvedValue(
      ctxPlano0245(
        "mentor",
        dupla({ recessos: [], planos: [planoVivo] })
      )
    );
    const r = await responderPlanoComRecesso(
      "pl-1",
      "aceitar",
      decisoes,
      "d-1"
    );
    expect(r).toMatchObject({ ok: true });
    expect(chamadasRpc0245("declarar_recesso")).toHaveLength(0);
    expect(chamadasRpc0245("plano_substituir")).toHaveLength(0);
    const resp = chamadasRpc0245("plano_responder");
    expect(resp).toHaveLength(1);
    expect(resp[0]).toEqual({
      p_plano: "pl-1",
      p_acao: "aceitar",
      p_motivo: null,
      p_decisoes: [{ cicloEventoId: REC_0245, usa: true }],
    });
  });

  it("decisão que MUDA data: declara de verdade e substitui a versão (origem 'dupla')", async () => {
    const decisoes = [{ cicloEventoId: REC_0245, usa: false }];
    // escopo gravado com datas que a re-simulação não reproduz → recalcula
    const planoVivo = planoVivo0245("pl-1", {
      numeros: [1],
      ritmo: 1,
      janela: { inicio: "2026-01-12", fim: "2026-12-01" },
      passos: [{ numero: 1, data: "2030-01-01", acao: "agendar" }],
      decisoes: {
        recessos: [
          { cicloEventoId: REC_0245, usa: true, origem: "proposta" },
        ],
        sem_grade: false,
      },
      assumido: true,
    });
    mPlano.contextoPlano.mockResolvedValue(
      ctxPlano0245(
        "mentor",
        dupla({ recessos: [], planos: [planoVivo] })
      )
    );
    const r = await responderPlanoComRecesso(
      "pl-1",
      "aceitar",
      decisoes,
      "d-1"
    );
    expect(r).toMatchObject({ ok: true, novaVersao: true });
    const decl = chamadasRpc0245("declarar_recesso");
    expect(decl).toHaveLength(1);
    expect(decl[0]).toMatchObject({
      p_dupla: "d-1",
      p_evento: REC_0245,
      p_usa: false,
    });
    const sub = chamadasRpc0245("plano_substituir");
    expect(sub).toHaveLength(1);
    expect(sub[0]).toMatchObject({
      p_plano: "pl-1",
      p_dupla: "d-1",
      p_via: "app",
    });
    const escopo = sub[0].p_escopo as DuplaPlano["escopo"];
    expect(escopo.decisoes?.recessos).toEqual([
      { cicloEventoId: REC_0245, usa: false, origem: "dupla" },
    ]);
    expect(escopo.decisoes?.ajuste_no_aceite).toBe(true);
    // a declaração autoral sai ANTES de fechar a versão velha
    const iDecl = mPlano.rpc.mock.calls.findIndex(
      (c) => c[0] === "declarar_recesso"
    );
    const iSub = mPlano.rpc.mock.calls.findIndex(
      (c) => c[0] === "plano_substituir"
    );
    expect(iDecl).toBeGreaterThanOrEqual(0);
    expect(iDecl).toBeLessThan(iSub);
  });

  it("0246: aceite só com decisão fora da janela não envia p_decisoes", async () => {
    const planoVivo = planoVivo0245("pl-1", {
      numeros: [1],
      ritmo: 1,
      janela: { inicio: "2026-01-12", fim: "2026-12-01" },
      passos: [{ numero: 1, data: "2026-01-13", acao: "agendar" }],
    });
    mPlano.contextoPlano.mockResolvedValue(
      ctxPlano0245(
        "mentor",
        dupla({ recessos: [], planos: [planoVivo] })
      )
    );
    const r = await responderPlanoComRecesso(
      "pl-1",
      "aceitar",
      [{ cicloEventoId: REC_FORA_0245, usa: false }],
      "d-1"
    );
    expect(r).toMatchObject({ ok: true });
    expect(chamadasRpc0245("declarar_recesso")).toHaveLength(0);
    expect(chamadasRpc0245("plano_substituir")).toHaveLength(0);
    const resp = chamadasRpc0245("plano_responder");
    expect(resp).toHaveLength(1);
    expect("p_decisoes" in resp[0]).toBe(false);
  });

  it("contestar nunca declara recesso — nem via p_decisoes", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      ctxPlano0245("mentor", dupla({ recessos: [] }))
    );
    const r = await responderPlanoComRecesso(
      "pl-1",
      "contestar",
      [{ cicloEventoId: REC_0245, usa: false }],
      "d-1"
    );
    expect(r).toMatchObject({ ok: true });
    expect(chamadasRpc0245("declarar_recesso")).toHaveLength(0);
    const resp = chamadasRpc0245("plano_responder");
    expect(resp).toHaveLength(1);
    expect(resp[0]).toEqual({
      p_plano: "pl-1",
      p_acao: "contestar",
      p_motivo: null,
    });
    expect("p_decisoes" in resp[0]).toBe(false);
  });
});

describe("simularPlano — o recesso respondido volta na resposta", () => {
  beforeEach(() => {
    vi.setSystemTime(AGORA_0245);
    mPlano.contextoPlano.mockReset();
    mPlano.getCicloEventos.mockReset().mockResolvedValue(eventos0245);
  });
  afterEach(() => vi.useRealTimers());

  it("a resposta ainda não gravada vem com `usa` preenchido", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      ctxPlano0245("mentor", dupla({ recessos: [] }))
    );
    const r = await simularPlano("d-1", {
      ritmo: 1,
      decisoes: [{ cicloEventoId: REC_0245, usa: false }],
    });
    expect(r).toMatchObject({ ok: true });
    if (!("ok" in r)) return;
    expect(r.recessos.find((x) => x.cicloEventoId === REC_0245)?.usa).toBe(
      false
    );
  });
});

describe("aplicar passo — a agenda é conferida no servidor", () => {
  const EM = "2026-01-20T19:00:00-03:00";
  const comPlano = (
    encontros: Encontro[],
    passos: { numero: number }[] = []
  ) =>
    ctxPlano0245(
      "mentor",
      dupla({
        encontros,
        planos: [{ id: "pl-1", passos } as unknown as DuplaPlano],
      })
    );

  beforeEach(() => {
    vi.setSystemTime(AGORA_0245);
    mPlano.rpc.mockReset().mockResolvedValue({ data: {}, error: null });
    mPlano.contextoPlano.mockReset();
    mPlano.emitirEvento.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => vi.useRealTimers());

  it("horário de outro encontro da dupla é recusado, dizendo qual", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      comPlano([enc(7, { data_hora: "2026-01-20T19:30:00-03:00" })])
    );
    const r = await aplicarPassoPlano("pl-1", 6, EM, undefined, undefined, "d-1");
    expect(r).toMatchObject({ error: expect.stringContaining("7º encontro") });
    expect(chamadasRpc0245("plano_aplicar_passo")).toHaveLength(0);
  });

  it("encontro do jovem em outra dupla também recusa", async () => {
    mPlano.contextoPlano.mockResolvedValue(comPlano([]));
    mPlano.rpc.mockImplementation(async (fn: string) => ({
      data: fn === "conflito_encontro" ? [{ numero: 1 }] : {},
      error: null,
    }));
    const r = await aplicarPassoPlano("pl-1", 6, EM, undefined, undefined, "d-1");
    expect(r).toMatchObject({ error: expect.stringContaining("outro encontro") });
    expect(chamadasRpc0245("plano_aplicar_passo")).toHaveLength(0);
  });

  it("mudar a data de um encontro leva o motivo que o banco exige e mantém o link", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      comPlano([
        enc(6, {
          status: "nao_aconteceu",
          data_hora: "2026-01-06T19:00:00-03:00",
          link: "https://meet.example/x",
        }),
      ])
    );
    const r = await aplicarPassoPlano("pl-1", 6, EM, undefined, undefined, "d-1");
    expect(r).toMatchObject({ ok: true });
    expect(chamadasRpc0245("plano_aplicar_passo")[0]).toMatchObject({
      p_motivo: expect.stringContaining("plano"),
      p_link: "https://meet.example/x",
    });
  });

  it("passo já marcado noutra data não finge que gravou a nova", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      comPlano(
        [enc(6, { data_hora: "2026-01-22T19:00:00-03:00" })],
        [{ numero: 6 }]
      )
    );
    const r = await aplicarPassoPlano("pl-1", 6, EM, undefined, undefined, "d-1");
    expect(r).toMatchObject({
      error: expect.stringContaining("22/01 às 19:00"),
    });
    expect(chamadasRpc0245("plano_aplicar_passo")).toHaveLength(0);
  });

  it("a sessão de 2h não passa por cima de um encontro na 2ª hora", async () => {
    mPlano.contextoPlano.mockResolvedValue(
      comPlano([enc(8, { data_hora: "2026-01-20T20:00:00-03:00" })])
    );
    const r = await aplicarSessaoPlano(
      "pl-1",
      [6, 7],
      EM,
      120,
      undefined,
      undefined,
      "d-1"
    );
    expect(r).toMatchObject({ error: expect.stringContaining("8º encontro") });
    expect(chamadasRpc0245("plano_aplicar_sessao")).toHaveLength(0);
  });
});
