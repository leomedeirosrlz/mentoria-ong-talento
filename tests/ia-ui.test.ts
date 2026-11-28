// genUI direto (lib/ia/ui.ts): o projetor recorta o resultado da tool ao
// que o card mostra. Aqui se prova o contrato que a rota emite — lista
// vazia não vira card, lookup intermediário não vira card, o jovem não
// recebe semáforo, e os cortes (≤5 destaques, ≤12 encontros…) seguram o
// payload pequeno.

import { describe, expect, it } from "vitest";
import {
  juntarUi,
  uiDaTool,
  uiDosInstrumentos,
  type UiBloco,
  type UiDuplas,
  type UiPlano,
  type UiSaude,
} from "@/lib/ia/ui";
import { systemPromptIa } from "@/lib/ia/prompts";

const dupla = (i: number, extra: Record<string, unknown> = {}) => ({
  dupla_id: `d-${i}`,
  mentor: `Mentor ${i}`,
  mentorado: `Jovem ${i}`,
  trilha: "dpp",
  status: "ativa",
  semaforo: "ok",
  motivo: null,
  apoio: { aberto: false },
  esperado: 5,
  feitos: 5,
  ...extra,
});

describe("resumo_semana → saude", () => {
  const saude = { em_andamento: 8, risco: 2, atencao: 3, em_dia: 3, apoio: 1, pausadas: 1, concluidas: 2, encerradas: 2 };

  it("contagem vem pronta da tool e destaques só pegam quem pede ação", () => {
    const duplas = [
      dupla(1, { apoio: { aberto: true } }),
      dupla(2, { semaforo: "risco", motivo: "2 encontros atrasados" }),
      dupla(3, { semaforo: "atencao" }),
      dupla(4),
    ];
    const b = uiDaTool("resumo_semana", { saude, duplas });
    expect(b?.kind).toBe("saude");
    if (b?.kind !== "saude") return;
    expect(b.contagem).toEqual(saude);
    expect(b.pedem_acao).toBe(3);
    expect(b.destaques.map((d) => d.id)).toEqual(["d-1", "d-2", "d-3"]);
    expect(b.destaques[0].apoio).toBe(true);
  });

  it("corta em 5 destaques mas conta todas", () => {
    const duplas = Array.from({ length: 9 }, (_, i) => dupla(i, { semaforo: "risco" }));
    const b = uiDaTool("resumo_semana", { saude, duplas });
    if (b?.kind !== "saude") throw new Error("sem card");
    expect(b.destaques).toHaveLength(5);
    expect(b.pedem_acao).toBe(9);
  });

  it("sem duplas não vira card", () => {
    expect(uiDaTool("resumo_semana", { saude, duplas: [] })).toBeNull();
  });
});

describe("ficha_dupla → dupla", () => {
  const base = {
    dupla_id: "d-1",
    trilha: "dpp",
    status: "ativa",
    turma: "T1",
    mentor: "Ana",
    mentorado: "Bia",
    supervisor: "Cris",
    encontros: [
      { numero: 1, status: "realizado", tem_registro: true },
      { numero: 2, status: "agendado", tem_registro: false },
    ],
    proximo_encontro: { numero: 2, data_hora: "2026-11-03T22:00:00Z" },
  };

  it("staff recebe situação e apoio", () => {
    const b = uiDaTool("ficha_dupla", {
      ...base,
      semaforo: "atencao",
      motivo: "registro pendente",
      apoio: { aberto: true },
      registro_pendente: true,
      esperado: 2,
      feitos: 1,
    });
    if (b?.kind !== "dupla") throw new Error("sem card");
    expect(b.semaforo).toBe("atencao");
    expect(b.apoio).toBe(true);
    expect(b.feitos).toBe(1);
    expect(b.proximo).toEqual({ numero: 2, data_hora: "2026-11-03T22:00:00Z" });
  });

  it("jovem (sem semáforo na tool) não recebe situação no card", () => {
    const b = uiDaTool("ficha_dupla", base);
    if (b?.kind !== "dupla") throw new Error("sem card");
    expect(b).not.toHaveProperty("semaforo");
    expect(b).not.toHaveProperty("apoio");
    expect(b.feitos).toBe(1); // derivado dos encontros realizados
  });

  it("dupla fora do alcance (null) não vira card", () => {
    expect(uiDaTool("ficha_dupla", null)).toBeNull();
  });
});

describe("demais tools", () => {
  it("agenda corta em 12 e guarda o total", () => {
    const encontros = Array.from({ length: 20 }, (_, i) => ({
      dupla_id: `d-${i}`,
      mentor: "A",
      mentorado: "B",
      numero: 3,
      status: "agendado",
      data_hora: `2026-11-0${(i % 9) + 1}T22:00:00Z`,
    }));
    const b = uiDaTool("agenda_do_periodo", { desde: "a", ate: "b", total: 20, encontros });
    if (b?.kind !== "agenda") throw new Error("sem card");
    expect(b.encontros).toHaveLength(12);
    expect(b.total).toBe(20);
  });

  it("capacidade ordena pelos mais ocupados", () => {
    const b = uiDaTool("capacidade_mentores", {
      mentores: [
        { mentor_id: "1", nome: "Livre", trilha: "dpp", em_uso: 0, capacidade: 2 },
        { mentor_id: "2", nome: "Cheio", trilha: "dpp", em_uso: 2, capacidade: 2 },
      ],
    });
    if (b?.kind !== "capacidade") throw new Error("sem card");
    expect(b.mentores.map((m) => m.nome)).toEqual(["Cheio", "Livre"]);
  });

  it("chamados vêm mais recentes primeiro, com o id do deep-link", () => {
    const b = uiDaTool("chamados_resumo", {
      aberto: 1,
      em_atendimento: 1,
      chamados: [
        { id: "cha-1", numero: "C-1", categoria: "agenda", assunto: "x", status: "aberto", criado_em: "2026-10-01" },
        { id: "cha-2", numero: "C-2", categoria: "outro", assunto: "y", status: "em_atendimento", criado_em: "2026-10-20" },
      ],
    });
    if (b?.kind !== "chamados") throw new Error("sem card");
    expect(b.chamados[0].numero).toBe("C-2");
    // o card linka cada linha pra /chamados?c=<uuid> — sem id vaza nada
    expect(b.chamados[0].id).toBe("cha-2");
  });

  it("guia limpa o trecho, corta na frase e nunca leva a pagina sintética", () => {
    const b = uiDaTool("guia_consulta", {
      fontes: [
        {
          guia: "guia-mentor-dpp",
          secao: "10",
          pagina: 42, // id do chunk — não pode vazar pro card
          trecho: `<b>Preserve</b> a **dupla** | segue ${"x".repeat(400)}`,
        },
      ],
    });
    if (b?.kind !== "fontes") throw new Error("sem card");
    expect(b.fontes[0].trecho.length).toBeLessThanOrEqual(320);
    expect(b.fontes[0].trecho).toContain("Preserve a dupla · segue");
    expect(b.fontes[0].trecho).not.toMatch(/<b>|\*\*|\|/);
    expect("pagina" in b.fontes[0]).toBe(false);
  });

  it("pessoas_agregado → agregado com título, recorte e cauda honesta", () => {
    const b = uiDaTool("pessoas_agregado", {
      dimensao: "estado",
      titulo: "Pessoas por estado (UF)",
      recorte: "Mentorado · SP",
      total_pessoas: 20,
      universo: "pessoas ativas",
      participacao_multipla: false,
      grupos: [
        { chave: "SP", rotulo: "SP", pessoas: 12, percentual: 60 },
        { chave: "__nao_informado", rotulo: "Não informado", pessoas: 3, percentual: 15 },
      ],
      outros: { grupos: 2, pessoas: 5 },
      linhas: [{ nome: "Ana", papel: "Mentorado" }],
    });
    if (b?.kind !== "agregado") throw new Error("sem card");
    expect(b.titulo).toBe("Pessoas por estado (UF)");
    expect(b.recorte).toBe("Mentorado · SP");
    expect(b.total).toBe(20);
    expect(b.itens).toHaveLength(2);
    // a chave de máquina viaja pro card desenhar o hatch do buraco
    expect(b.itens[1].chave).toBe("__nao_informado");
    expect(b.outros).toEqual({ pessoas: 5, grupos: 2 });
  });

  it("pessoas_agregado sem grupos não vira card (recorte vazio é texto)", () => {
    expect(
      uiDaTool("pessoas_agregado", { grupos: [], total_pessoas: 0 })
    ).toBeNull();
  });

  it("lookup intermediário e tool sem card não viram card", () => {
    expect(uiDaTool("duplas_do_usuario", { duplas: [{ dupla_id: "x" }] })).toBeNull();
    expect(uiDaTool("tool_que_nao_existe", { a: 1 })).toBeNull();
    expect(uiDaTool("pessoas_busca", { pessoas: [] })).toBeNull();
  });

  it("instrumentos contam entregas por status", () => {
    const b = uiDosInstrumentos("d-1", [
      {
        sistema: "roda_da_vida",
        titulo: "Roda da Vida",
        entregas: [{ status: "respondido" }, { status: "pendente" }, { status: "expirado" }],
      },
    ]);
    expect(b?.itens[0]).toEqual({
      sistema: "roda_da_vida",
      titulo: "Roda da Vida",
      respondidos: 1,
      pendentes: 1,
    });
    expect(uiDosInstrumentos("d-1", [])).toBeNull();
  });
});

describe("juntarUi", () => {
  it("mesmo kind: o último vence, ordem de chegada preservada", () => {
    const a = { kind: "pessoas", pessoas: [] } as UiBloco;
    const b = { kind: "fila", mentorados: [], mentores: [], total_mentorados: 0, total_mentores: 0 } as UiBloco;
    const a2 = { kind: "pessoas", pessoas: [{ id: "1", nome: "X", papel: null }] } as UiBloco;
    expect(juntarUi(juntarUi(juntarUi([], a), b), a2)).toEqual([b, a2]);
  });
});

describe("prompt v3", () => {
  it("apresenta a Liza e manda não repetir o card", () => {
    const p = systemPromptIa(["coordenacao"]);
    expect(p).toContain("Liza");
    expect(p).toContain("Não repita a lista");
    for (const tag of ["sugestoes", "escolha", "rascunho", "passos", "destaque"])
      expect(p).toContain(`\`\`\`${tag}`);
  });

  it("ficha da dupla aberta vira contexto de 'esta dupla'", () => {
    const id = "11111111-2222-3333-4444-555555555555";
    expect(systemPromptIa(["mentor_dpp"], `/duplas/${id}`)).toContain(
      `ficha da dupla ${id}`
    );
    expect(systemPromptIa(["mentor_dpp"])).not.toContain("está agora na página");
  });
});

// ---------- mentorado (pacote liza nov/2026) ----------
// As tools do jovem projetam sem vazar instrumento de equipe: a dupla dele
// não tem semáforo/motivo, os pedidos saem com rótulo próprio e a ajuda
// vira citação "Ajuda do Realiza" no card de fontes.

describe("tools do mentorado → cards", () => {
  it("minha_dupla → dupla sem semáforo (ramo jovem)", () => {
    const b = uiDaTool("minha_dupla", {
      dupla_id: "d-1",
      trilha: "dpp",
      status: "ativa",
      turma: "T1",
      mentor: "Ana",
      supervisor: "Paulo",
      encontros: [
        { numero: 1, status: "realizado", data_hora: "2026-01-10T19:00:00Z" },
        { numero: 2, status: "agendado", data_hora: "2026-01-20T19:00:00Z" },
      ],
    });
    expect(b?.kind).toBe("dupla");
    if (b?.kind !== "dupla") return;
    expect(b.semaforo).toBeUndefined();
    expect(b.feitos).toBe(1);
    expect(b.proximo).toEqual({ numero: 2, data_hora: "2026-01-20T19:00:00Z" });
    expect(b.encontros.every((e) => !e.tem_registro)).toBe(true);
  });

  it("minha_dupla → remarcado conta como próximo (mesma regra da agenda)", () => {
    const b = uiDaTool("minha_dupla", {
      dupla_id: "d-1",
      trilha: "dpp",
      status: "ativa",
      turma: "T1",
      mentor: "Ana",
      supervisor: "Paulo",
      encontros: [
        { numero: 1, status: "realizado", data_hora: "2026-01-10T19:00:00Z" },
        { numero: 2, status: "remarcado", data_hora: "2026-01-22T19:00:00Z" },
      ],
    });
    if (b?.kind !== "dupla") throw new Error("sem card");
    expect(b.proximo).toEqual({ numero: 2, data_hora: "2026-01-22T19:00:00Z" });
  });

  it("ficha_dupla no ramo jovem usa o mentorado que a tool emite (\"Você\")", () => {
    const b = uiDaTool("ficha_dupla", {
      dupla_id: "d-1",
      trilha: "dpp",
      status: "ativa",
      turma: "T1",
      mentor: "Ricardo",
      mentorado: "Você",
      encontros: [{ numero: 1, status: "realizado" }],
      proximo_encontro: { numero: 2, data_hora: "2026-02-03T19:00:00Z" },
    });
    if (b?.kind !== "dupla") throw new Error("sem card");
    expect(b.mentorado).toBe("Você");
    expect(b.proximo).toEqual({ numero: 2, data_hora: "2026-02-03T19:00:00Z" });
    expect(b).not.toHaveProperty("semaforo");
  });

  it("minha_agenda → agenda só com próximos", () => {
    const b = uiDaTool("minha_agenda", {
      proximos: [
        { dupla_id: "d-1", numero: 3, data_hora: "2026-02-03T19:00:00Z", status: "agendado" },
        { dupla_id: "d-1", numero: 4, data_hora: "2026-02-10T19:00:00Z", status: "agendado" },
      ],
      ultimos_realizados: [{ numero: 2, realizado_em: "2026-01-27T19:00:00Z" }],
    });
    expect(b?.kind).toBe("agenda");
    if (b?.kind !== "agenda") return;
    expect(b.encontros).toHaveLength(2);
    expect(b.encontros[0].mentor).toBeNull();
  });

  it("meus_combinados → combinados pendente + feito", () => {
    const b = uiDaTool("meus_combinados", {
      pendentes: [{ texto: "Atualizar o PDM", prazo: "2026-02-05", criado_em: "x" }],
      feitos_recentes: [{ texto: "Responder a Visão" }],
    });
    expect(b?.kind).toBe("combinados");
    if (b?.kind !== "combinados") return;
    expect(b.pendentes[0].texto).toBe("Atualizar o PDM");
    expect(b.feitos).toEqual(["Responder a Visão"]);
  });

  it("meu_progresso → jornada com esteira respondido × pendente", () => {
    const b = uiDaTool("meu_progresso", {
      dupla_id: "d-1",
      instrumentos: [
        { sistema: "visao", titulo: "Visão", respondidos: 1, pendentes: 0 },
        { sistema: "pdm", titulo: "PDM", respondidos: 0, pendentes: 1 },
      ],
      total_respondidos: 1,
      total_pendentes: 1,
    });
    expect(b?.kind).toBe("jornada");
    if (b?.kind !== "jornada") return;
    expect(b.instrumentos).toHaveLength(2);
    expect(b.total_respondidos).toBe(1);
  });

  it("meus_pedidos → pedidos até 5, sem campos internos", () => {
    const b = uiDaTool("meus_pedidos", {
      pedidos: [
        { especialista: "Dra. Lia", sobre: "carreira", status: "aberta", criado_em: "2026-01-01" },
      ],
    });
    expect(b?.kind).toBe("pedidos");
    if (b?.kind !== "pedidos") return;
    expect(b.pedidos[0].especialista).toBe("Dra. Lia");
    expect("mentorado_id" in b.pedidos[0]).toBe(false);
  });

  it("ajuda_faq → fontes com rótulo da Ajuda", () => {
    const b = uiDaTool("ajuda_faq", {
      respostas: [
        { pergunta: "Quem marca os encontros?", resposta: "Você e seu mentor…", links: [] },
      ],
    });
    expect(b?.kind).toBe("fontes");
    if (b?.kind !== "fontes") return;
    expect(b.fontes[0].guia).toBe("Ajuda do Realiza");
  });

  it("lista vazia não vira card (minha_dupla sem dupla, agenda sem encontro)", () => {
    expect(uiDaTool("minha_dupla", null)).toBeNull();
    expect(uiDaTool("minha_agenda", { proximos: [] })).toBeNull();
    expect(uiDaTool("meus_combinados", { pendentes: [], feitos_recentes: [] })).toBeNull();
  });
});

// ---------- genUI rica (026) ----------
// O UiPlano carrega a evidência que o card precisa pra nomear a dupla e
// explicar o "conversa" (FR-004), a linha-mini de dupla ganha o próximo
// encontro e o panorama vira o card "duplas" (FR-006/007).

const ITEM_DUPLA_026 = {
  dupla_id: "d-1",
  mentor: "Ricardo Alves",
  mentorado: "Ana Beatriz",
  trilha: "dpp",
  status: "ativa",
  desfecho: null,
  semaforo: "risco",
  motivo: "2 encontros atrasados",
  apoio: { aberto: true },
  esperado: 5,
  feitos: 3,
  registro_pendente: false,
  proximo_encontro: { numero: 6, data_hora: "2026-12-01T19:00:00.000Z" },
};

describe("uiDaTool — plano_em_dia (026/FR-004)", () => {
  const payload = {
    dupla_id: "d-1",
    trilha: "dpp",
    mentor: "Ricardo Alves",
    mentorado: "Ana Beatriz",
    aplicavel: true,
    em_dia: false,
    estado: "conversa",
    nivel: "conversa_coord",
    sugestao: "Em dia só em 20 de mar. de 2027…",
    plano: null,
    pendencias_registro: [
      { encontro_id: "e-1", numero: 3, estado: "pendente_registro", data_hora: null },
    ],
    passos: [
      {
        numero: 5,
        titulo: "Escolhas",
        acao: "agendar",
        encontro_id: null,
        data_sugerida: "2026-11-28",
        data_oficial: "2026-11-24",
        vence_no_caminho: false,
        precondicao: "Roda da Vida respondida",
        aviso: null,
      },
      {
        numero: 7,
        titulo: "Metas em ação",
        acao: "travado",
        encontro_id: "e-7",
        data_sugerida: "2026-12-10",
        data_oficial: "2026-12-08",
        vence_no_caminho: true,
        precondicao: null,
        aviso: "A data sugerida passa do encerramento do ciclo.",
      },
    ],
    data_recuperacao: null,
    data_projetada: "2027-03-20",
    cabem_ate_encerramento: { cabem: 12, faltam: 16 },
    encerramento: "2027-03-05",
    avisos: ["a1", "a2", "a3", "a4"],
  };

  it("carrega nomes, evidência do conversa e os campos novos por passo", () => {
    const b = uiDaTool("plano_em_dia", payload) as UiPlano;
    expect(b.kind).toBe("plano");
    expect(b.mentor).toBe("Ricardo Alves");
    expect(b.mentorado).toBe("Ana Beatriz");
    expect(b.data_projetada).toBe("2027-03-20");
    expect(b.cabem_ate_encerramento).toEqual({ cabem: 12, faltam: 16 });
    expect(b.encerramento).toBe("2027-03-05");
    expect(b.avisos).toHaveLength(4); // sem o cap de 3
    const p = b.passos[1];
    expect(p.encontro_id).toBe("e-7");
    expect(p.data_oficial).toBe("2026-12-08");
    expect(p.vence_no_caminho).toBe(true);
  });

  it("melhor caminho e alternativas do motor de cenários (1126)", () => {
    const b = uiDaTool("plano_em_dia", {
      ...payload,
      melhor: {
        id: "recesso_segue_fusao",
        rotulo: "recesso: seguir · fusão em pares",
        viavel: true,
        data: "2026-12-28",
        sessoes: 6,
        decisaoRecesso: "segue",
        fusao: [[6, 7]],
        cabem: { cabem: 12, faltam: 12 },
      },
      cenarios: [
        { id: "recesso_segue_fusao", rotulo: "recesso: seguir · fusão em pares", viavel: true, data: "2026-12-28" },
        { id: "fusao_pares", rotulo: "fusão em pares", viavel: true, data: "2027-01-05" },
        { id: "recesso_pausa", rotulo: "recesso: pausar", viavel: false, data: "2027-01-29" },
      ],
    }) as UiPlano;
    expect(b.melhor?.data).toBe("2026-12-28");
    expect(b.melhor?.decisao_recesso).toBe("segue");
    expect(b.melhor?.fusao).toEqual([[6, 7]]);
    expect(b.alternativas).toEqual([
      { rotulo: "fusão em pares", data: "2027-01-05" },
    ]);
  });

  it("caminho de menor fricção substitui a simulação base conversa (1126)", () => {
    const passo = (numero: number, dia: string) => ({
      numero,
      titulo: `Encontro ${numero}`,
      acao: "agendar",
      encontro_id: null,
      data_sugerida: dia,
      data_oficial: "2026-12-01",
      vence_no_caminho: false,
      precondicao: null,
      aviso: null,
    });
    const b = uiDaTool("plano_em_dia", {
      ...payload,
      estado: "conversa",
      data_recuperacao: null,
      caminho: {
        rotulo: "fusão em 2 pares",
        data: "2026-12-20",
        sessoes: 8,
        ritmo: 1,
        fusao: [
          [6, 7],
          [8, 9],
        ],
        decisaoRecesso: null,
        exigencias: ["fundir 2 pares (6+7, 8+9)"],
        passos: [passo(6, "2026-12-20"), passo(7, "2026-12-20")],
      },
    }) as UiPlano;
    expect(b.estado).toBe("recuperacao");
    expect(b.data_recuperacao).toBe("2026-12-20");
    expect(b.ritmo).toBe(1);
    expect(b.passos.map((p) => p.numero)).toEqual([6, 7]);
    expect(b.caminho?.exigencias).toEqual(["fundir 2 pares (6+7, 8+9)"]);
    expect(b.nivel).toBeNull();
  });

  it("caminho substitui a base em qualquer estado, não só conversa", () => {
    const passo = (numero: number, dia: string) => ({
      numero,
      titulo: `Encontro ${numero}`,
      acao: "agendar",
      encontro_id: null,
      data_sugerida: dia,
      data_oficial: "2026-12-01",
      vence_no_caminho: false,
      precondicao: null,
      aviso: null,
    });
    const b = uiDaTool("plano_em_dia", {
      ...payload,
      estado: "recuperacao",
      nivel: "semana_dupla",
      ritmo: 2,
      data_recuperacao: "2027-02-10",
      passos: [passo(5, "2027-02-01")],
      caminho: {
        rotulo: "fusão em pares",
        data: "2026-12-20",
        sessoes: 4,
        ritmo: 1,
        fusao: [[6, 7]],
        decisaoRecesso: null,
        exigencias: [],
        passos: [passo(6, "2026-12-20"), passo(7, "2026-12-20")],
      },
    }) as UiPlano;
    expect(b.estado).toBe("recuperacao");
    expect(b.data_recuperacao).toBe("2026-12-20");
    expect(b.ritmo).toBe(1);
    expect(b.passos.map((p) => p.numero)).toEqual([6, 7]);
    expect(b.nivel).toBeNull();
  });

  it("sem matriz no payload, melhor fica null (retrocompatível)", () => {
    const b = uiDaTool("plano_em_dia", payload) as UiPlano;
    expect(b.melhor).toBeNull();
    expect(b.alternativas).toEqual([]);
  });

  it("ritmo deriva do nível quando a tool não serializa", () => {
    const b = uiDaTool("plano_em_dia", payload) as UiPlano;
    expect(b.ritmo).toBe(7); // conversa_coord → melhor simulação (1/dia)
    const duplaRec = { ...payload, nivel: "semana_dupla", estado: "recuperacao" };
    expect((uiDaTool("plano_em_dia", duplaRec) as UiPlano).ritmo).toBe(2);
  });

  it("em_dia sem passos ainda vira card — o veredito positivo é explícito", () => {
    const b = uiDaTool("plano_em_dia", {
      ...payload,
      em_dia: true,
      estado: "em_dia",
      nivel: "ritmo_normal",
      passos: [],
      pendencias_registro: [],
      avisos: [],
    }) as UiPlano;
    expect(b).not.toBeNull();
    expect(b.estado).toBe("em_dia");
    expect(b.passos).toHaveLength(0);
  });

  it("em dia com caminho no payload descarta o caminho e mantém o veredito", () => {
    const passo = (numero: number, dia: string) => ({
      numero,
      titulo: `Encontro ${numero}`,
      acao: "agendar",
      encontro_id: null,
      data_sugerida: dia,
      data_oficial: "2026-12-01",
      vence_no_caminho: false,
      precondicao: null,
      aviso: null,
    });
    const b = uiDaTool("plano_em_dia", {
      ...payload,
      em_dia: true,
      estado: "em_dia",
      passos: [],
      pendencias_registro: [],
      caminho: {
        rotulo: "fusão em pares",
        data: "2026-12-20",
        sessoes: 4,
        ritmo: 1,
        fusao: [[6, 7]],
        decisaoRecesso: null,
        exigencias: ["juntar 6+7"],
        passos: [passo(6, "2026-12-20"), passo(7, "2026-12-20")],
      },
    }) as UiPlano;
    expect(b.em_dia).toBe(true);
    expect(b.estado).toBe("em_dia");
    expect(b.caminho).toBeNull();
    expect(b.passos).toHaveLength(0);
  });

  it("caminho sem passos não substitui a base nem vira recuperação", () => {
    const b = uiDaTool("plano_em_dia", {
      ...payload,
      estado: "em_dia",
      em_dia: true,
      passos: [],
      pendencias_registro: [],
      caminho: {
        rotulo: "vazio",
        data: null,
        sessoes: 0,
        ritmo: 1,
        fusao: [],
        decisaoRecesso: null,
        exigencias: [],
        passos: [],
      },
    }) as UiPlano;
    expect(b.caminho).toBeNull();
    expect(b.estado).toBe("em_dia");
    expect(b.data_recuperacao).toBeNull();
  });

  it("campos do combinado (527): grade, recessos pendentes, doc e falta", () => {
    const b = uiDaTool("plano_em_dia", {
      ...payload,
      estado: "recuperacao",
      nivel: "semana_dupla",
      grade: { mentor: true, jovem: false, dias_comuns: 0, sem_grade: false },
      recessos_pendentes: [
        {
          ciclo_evento_id: "ev-1",
          titulo: "Recesso de verão",
          inicio: "2026-12-20",
          fim: "2027-01-05",
        },
        { ciclo_evento_id: "", titulo: "sem id sai" },
      ],
      doc: [{ kind: "par", html: "<b>Vocês propuseram</b>" }],
      plano: {
        id: "p-1",
        status: "proposto",
        versao: 1,
        aprovado_lado: null,
        aceito_mentor: false,
        aceito_mentorado: false,
        falta: "dupla",
        expira_em: "2026-12-05",
        ritmo: 2,
      },
    }) as UiPlano;
    expect(b.grade).toEqual({
      mentor: true,
      jovem: false,
      dias_comuns: 0,
      sem_grade: false,
    });
    // recesso sem id não vira item clicável
    expect(b.recessos_pendentes).toEqual([
      {
        ciclo_evento_id: "ev-1",
        titulo: "Recesso de verão",
        inicio: "2026-12-20",
        fim: "2027-01-05",
      },
    ]);
    expect(b.doc).toEqual([{ kind: "par", html: "<b>Vocês propuseram</b>" }]);
    expect(b.plano?.falta).toBe("dupla");
  });

  it("payload velho sem os campos novos degrada pra null/vazio", () => {
    const b = uiDaTool("plano_em_dia", payload) as UiPlano;
    expect(b.grade).toBeNull();
    expect(b.recessos_pendentes).toEqual([]);
    expect(b.doc).toBeNull();
    expect(b.plano).toBeNull();
  });
});

describe("uiDaTool — resumo_semana e duplas_panorama (026/FR-007)", () => {
  it("destaques do resumo copiam o proximo_encontro", () => {
    const b = uiDaTool("resumo_semana", {
      saude: { em_andamento: 4, risco: 1, atencao: 1, em_dia: 2, apoio: 1, pausadas: 0, concluidas: 0, encerradas: 0 },
      duplas: [ITEM_DUPLA_026, { ...ITEM_DUPLA_026, dupla_id: "d-2", semaforo: "ok", apoio: { aberto: false }, proximo_encontro: null }],
    }) as UiSaude;
    expect(b.destaques[0].proximo).toEqual({
      numero: 6,
      data_hora: "2026-12-01T19:00:00.000Z",
    });
  });

  it("duplas_panorama vira kind duplas com itens, total e truncado", () => {
    const b = uiDaTool("duplas_panorama", {
      total: 40,
      truncado: true,
      duplas: Array.from({ length: 6 }, (_, i) => ({
        ...ITEM_DUPLA_026,
        dupla_id: `d-${i}`,
      })),
    }) as UiDuplas;
    expect(b.kind).toBe("duplas");
    expect(b.itens).toHaveLength(6);
    expect(b.total).toBe(40);
    expect(b.truncado).toBe(true);
    expect(b.itens[0].proximo?.numero).toBe(6);
    expect(b.itens[0].apoio).toBe(true);
  });

  it("cap defensivo: mais de 6 itens recorta e marca truncado", () => {
    const b = uiDaTool("duplas_panorama", {
      total: 8,
      truncado: false,
      duplas: Array.from({ length: 8 }, (_, i) => ({
        ...ITEM_DUPLA_026,
        dupla_id: `d-${i}`,
      })),
    }) as UiDuplas;
    expect(b.itens).toHaveLength(6);
    expect(b.truncado).toBe(true);
  });

  it("lista vazia não vira card", () => {
    expect(
      uiDaTool("duplas_panorama", { total: 0, truncado: false, duplas: [] })
    ).toBeNull();
  });
});
