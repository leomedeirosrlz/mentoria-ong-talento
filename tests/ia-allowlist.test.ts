// Allowlist estática da camada de IA — o registry é o contrato inteiro
// que o modelo enxerga: o provider converte cada entrada em function
// calling (JSON Schema) e executarTool confia na chave pra achar a tool.
// Cada entrada tem que ser autossuficiente por construção:
//   · `nome` igual à chave do mapa — o modelo chama pela string e um
//     nome divergente quebraria o dispatch silenciosamente;
//   · descrição pt-BR não-vazia — é o que o modelo lê pra escolher;
//   · schema zod strict — campos fora do contrato são rejeitados;
//   · roles dentro do vocabulário app_role do banco — papel inventado
//     nunca casa com my_papeis() e a tool morreria fechada pra todos.
// O comportamento de execução (gate, zod, auditoria) já é coberto em
// ia-tools.test.ts — aqui é só a inspeção estática da allowlist.

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { IA_TOOLS, IA_TOOL_CATALOGO, IA_TOOL_NOMES } from "@/lib/ia/tools";
import type { AppRole } from "@/lib/types";

// vocabulário fechado do enum app_role (tipos.ts) — a fonte real é o banco
const APP_ROLES: readonly AppRole[] = [
  "coordenacao",
  "supervisor",
  "mentor_dpp",
  "mentor_especialista",
  "mentorado",
];

const UUID = "11111111-2222-4333-8444-555555555555";

/** Menor conjunto de args válido por tool — prova que o schema parseia
 *  e serve de base pro teste de estrictez (mesmo args + chave extra). */
const ARGS_MINIMOS: Record<string, Record<string, unknown>> = {
  resumo_semana: {},
  operacional_insights: {},
  pessoas_agregado: { dimensao: "estado" },
  ficha_dupla: { dupla_id: UUID },
  registros_da_dupla: { dupla_id: UUID },
  sintese_encontros: { dupla_id: UUID },
  horarios_em_comum: { dupla_id: UUID },
  marcar_nao_aconteceu: { encontro_id: UUID },
  salvar_link_encontro: { encontro_id: UUID, link: "" },
  criar_combinado: {
    dupla_id: UUID,
    numero: 5,
    descricao: "Refazer o currículo",
    responsavel: "mentorado",
  },
  marcar_combinado: { combinado_id: UUID, feito: true },
  aguardando_par: {},
  capacidade_mentores: {},
  adocao_por_superficie: {},
  adocao_por_dia: {},
  adocao_caminhos: {},
  adocao_coorte: {},
  adocao_funil: {},
  duplas_do_usuario: {},
  duplas_panorama: {},
  mensagem_template: { slug: "mensagem-preparacao" },
  agenda_do_periodo: {},
  historico_encontros: {},
  guia_consulta: { pergunta: "como funciona o encontro?" },
  instrumentos_da_dupla: { dupla_id: UUID },
  chamados_resumo: {},
  pessoas_busca: { nome: "Maria" },
  combinados_das_duplas: {},
  // mentorado (pacote nov/2026) — semArgs no resto, tópico na FAQ
  minha_dupla: {},
  minha_agenda: {},
  meus_combinados: {},
  meu_progresso: {},
  meus_pedidos: {},
  ajuda_faq: { topico: "encontro" },
  mural_especialista: {},
  encontros_retroativo: {},
  regularizacao_periodo: {},
  // escrita (MCP + confirmação) — args mínimos válidos por schema
  abrir_chamado: {
    categoria: "agenda",
    assunto: "Remarcar encontro",
    mensagem: "Preciso trocar o horário da próxima semana.",
  },
  comentar_chamado: { chamado_id: UUID, texto: "Atualização" },
  acrescentar_info_chamado: { chamado_id: UUID, texto: "Detalhe extra" },
  pedir_reabertura_chamado: { chamado_id: UUID },
  assumir_chamado: { chamado_id: UUID },
  atribuir_chamado: { chamado_id: UUID, para: UUID },
  devolver_chamado_fila: { chamado_id: UUID },
  resolver_chamado: { chamado_id: UUID, resumo: "Resolvido" },
  reabrir_chamado: { chamado_id: UUID },
  publicar_atualizacao_chamado: { chamado_id: UUID, texto: "Atualização" },
  jovem_marcar_combinado: { combinado_id: UUID, feito: true },
  jovem_agendar_encontro: {
    dupla_id: UUID,
    numero: 8,
    data_hora: "2026-11-10T19:00:00-03:00",
  },
  desmarcar_encontro: { encontro_id: UUID },
  jovem_marcar_aconteceu: { encontro_id: UUID },
  jovem_marcar_nao_aconteceu: { encontro_id: UUID },
  jovem_registrar_retroativo: {
    dupla_id: UUID,
    numero: 6,
    data_hora: "2026-11-10T19:00:00-03:00",
  },
  jovem_desfazer_retroativo: { encontro_id: UUID },
  declarar_recesso: { dupla_id: UUID, usa: false },
  disponibilidade_semana: {
    celulas: [{ dia: "seg", periodo: "noite" }],
  },
  jovem_pedir_especialista: {},
  confirmar_sugestao_especialista: { solicitacao_id: UUID },
  aceitar_solicitacao: { solicitacao_id: UUID },
  contra_propor_solicitacao: {
    solicitacao_id: UUID,
    slot: "2026-11-15T19:00:00-03:00",
  },
  recusar_solicitacao: { solicitacao_id: UUID, justificativa: "Sem agenda" },
  // escritas do domínio (REALIZA-126) — chat + MCP, confirmacao_id fica
  // fora do schema (executarTool extrai antes do parse)
  registrar_interacao: { dupla_id: UUID, tipo: "contato" },
  marcar_situacao_mentorado: { mentorado_id: UUID, situacao: "concluido" },
  emitir_link_instrumento: { dupla_id: UUID, sistema: "visao" },
  agendar_encontro: {
    dupla_id: UUID,
    numero: 6,
    data_hora: "2026-11-10T19:00:00-03:00",
  },
  editar_campo_pessoa: { pessoa_id: UUID, campo: "whatsapp", valor: "11987654321" },
  plano_em_dia: { dupla_id: UUID },
  // 459 — plano persistido + intervenções + ajustes de guia
  plano_propor: { dupla_id: UUID },
  plano_responder: { plano_id: UUID, acao: "aceitar" },
  plano_aplicar_passo: {
    plano_id: UUID,
    numero: 5,
    data_hora: "2026-11-10T19:00:00-03:00",
  },
  resumo_dupla: { dupla_id: UUID },
  meu_plano: {},
  intervencao_sugerir: { dupla_id: UUID, tipo: "pausa", destino: "auxiliar" },
  guia_ajustar: {
    dupla_id: UUID,
    numero: 5,
    ajustes: [{ sugestao: "Trazer o lanche", justificativa: "Ele gosta" }],
  },
  guia_limpar: { dupla_id: UUID, numero: 5 },
};

describe("allowlist — forma do registry", () => {
  it("a chave do mapa é o nome — sem divergência nem duplicata", () => {
    // Object.keys já garante chave única; o risco real é `nome` interno
    // divergir da chave e o dispatch por string achar outra tool
    expect(IA_TOOL_NOMES.length).toBeGreaterThan(0);
    for (const chave of IA_TOOL_NOMES) {
      expect(IA_TOOLS[chave].nome).toBe(chave);
    }
    // nome no formato que function-calling aceita (^[a-zA-Z0-9_-]+$)
    for (const t of Object.values(IA_TOOLS)) {
      expect(t.nome).toMatch(/^[a-zA-Z0-9_-]+$/);
    }
  });

  it("toda tool tem descrição pt-BR não-vazia", () => {
    for (const t of Object.values(IA_TOOLS)) {
      // descrição de verdade, não stub — o modelo escolhe por ela
      expect(t.descricao.trim().length).toBeGreaterThanOrEqual(20);
    }
  });

  it("toda tool tem schema zod que vira JSON Schema de objeto", () => {
    for (const t of Object.values(IA_TOOLS)) {
      expect(typeof t.schema.safeParse).toBe("function");
      // é isso que o provider manda como `parameters` na function
      const json = z.toJSONSchema(t.schema) as { type?: string };
      expect(json.type).toBe("object");
    }
  });

  it("agendar_encontro não é anunciado pra coordenação — quem marca é a dupla", () => {
    expect(IA_TOOLS.agendar_encontro.roles).not.toContain("coordenacao");
  });

  it("plano_responder aceita decisões estruturadas de recesso", () => {
    const r = IA_TOOLS.plano_responder.schema.safeParse({
      ...ARGS_MINIMOS.plano_responder,
      decisoes: [{ ciclo_evento_id: UUID, usa: true }],
    });
    expect(r.success).toBe(true);
  });

  it("todo schema é strict: args mínimos passam, chave extra não", () => {
    for (const [nome, t] of Object.entries(IA_TOOLS)) {
      const minimo = ARGS_MINIMOS[nome];
      // se ARGS_MINIMOS não cobre a tool nova, o teste avisa na hora
      expect(minimo, `ARGS_MINIMOS sem entrada pra ${nome}`).toBeDefined();
      expect(t.schema.safeParse(minimo).success).toBe(true);
      expect(
        t.schema.safeParse({ ...minimo, campo_que_nao_existe: 1 }).success
      ).toBe(false);
    }
  });

  it("toda role é um AppRole conhecido, sem duplicata na mesma tool", () => {
    for (const t of Object.values(IA_TOOLS)) {
      expect(t.roles.length).toBeGreaterThan(0);
      expect(new Set(t.roles).size).toBe(t.roles.length);
      for (const r of t.roles) {
        expect(APP_ROLES).toContain(r);
      }
    }
  });
});

describe("allowlist — catálogo pro transporte", () => {
  it("o catálogo espelha o registry: mesmos nomes, mesma ordem", () => {
    expect(IA_TOOL_CATALOGO.map((t) => t.nome)).toEqual(IA_TOOL_NOMES);
  });

  it("cada entrada do catálogo carrega descrição, roles e o mesmo schema", () => {
    for (const item of IA_TOOL_CATALOGO) {
      const t = IA_TOOLS[item.nome as keyof typeof IA_TOOLS];
      expect(item.descricao).toBe(t.descricao);
      expect(item.roles).toBe(t.roles);
      expect(item.schema).toBe(t.schema);
    }
  });
});
