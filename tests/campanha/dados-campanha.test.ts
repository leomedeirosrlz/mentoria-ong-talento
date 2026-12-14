import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  acaoPassosKitCompletoJovem,
  hrefDocumentoProprioJovem,
  getDadosPaginaCampanhaAdulto,
  getDadosPaginaCampanhaJovem,
  getDadosWizardRegularizacao,
  marcoInferidoDoLedger,
  superficiesDe,
} from "@/lib/dados-campanha";
import { hrefAnistiaNaFicha } from "@/lib/campanha-operacional";

const servidor = vi.hoisted(() => ({
  campanha: {
    id: "camp-1",
    ativa: true,
    inicio: "2026-01-01",
    fim: "2099-12-31",
    superficies: { equipe: true, jovem: true, estudio3d: false },
  },
  me: {
    id: "p-mentor",
    role: "mentor_dpp",
    papeis: ["mentor_dpp"],
    onboarded_em: "2026-01-01T12:00:00Z",
    cadastro_confirmado_em: "2026-01-01T12:00:00Z",
  },
  participantes: [] as unknown[],
  duplas: [] as unknown[],
  cicloEventos: [] as unknown[],
  jovemDuplas: [] as unknown[],
  previa: vi.fn(),
  statusAnistia: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => {
      const b: Record<string, unknown> = {};
      b.select = () => b;
      b.eq = () => b;
      b.limit = () => b;
      b.then = (
        res: (v: unknown) => unknown,
        rej?: (e: unknown) => unknown
      ) => Promise.resolve({ data: [], error: null }).then(res, rej);
      return b;
    },
  }),
}));

vi.mock("@/lib/queries", () => ({
  getMe: async () => servidor.me,
  getMinhasDuplas: async () => servidor.duplas,
  getDupla: async (id: string) =>
    (servidor.duplas as Array<{ id: string }>).find((d) => d.id === id) ?? null,
  getCicloEventos: async () => servidor.cicloEventos,
  getMeuMentorProfile: async () => ({ disponibilidade: null }),
}));

vi.mock("@/lib/queries-assinaturas", () => ({
  getMinhaAssinaturaTermo: async () => null,
}));

vi.mock("@/lib/queries-especialista", () => ({
  getMinhaGrade: async () => [],
}));

vi.mock("@/lib/queries-jovem", () => ({
  getJovemPerfil: async () => null,
  getJovemDuplas: async () => servidor.jovemDuplas,
  getJovemEncontros: async () => [],
  getJovemAssinaturas: async () => [],
  getJovemJornada: async () => null,
  getJovemRecessos: async () => [],
  getJovemPlano: async () => null,
}));

vi.mock("@/lib/queries-avaliacao", () => ({
  getJovemAvaliacoes: async () => [],
}));

vi.mock("@/lib/queries-campanha", () => ({
  getCampanhas: async () => [servidor.campanha],
  getCampanhaParticipanteProprio: async () => servidor.participantes,
  getCampanhaAnistiaPrevia: servidor.previa,
  getCampanhaAnistiaStatus: servidor.statusAnistia,
  getNumerosRematchKitJovem: async () => [],
  progressoKitCompletoJovemDeCoberturas: (input: {
    esperados: number;
    numerosRealizados: readonly number[];
    numerosRegularizadosOperacionais: readonly number[];
    numerosRematchComEfeitoKit: readonly number[];
  }) => {
    const realizados = new Set(input.numerosRealizados);
    const regularizados = new Set(
      [...input.numerosRegularizadosOperacionais, ...input.numerosRematchComEfeitoKit]
        .filter((numero) => !realizados.has(numero))
    );
    const considerados = Math.min(regularizados.size, 12);
    const total = realizados.size + considerados;
    const meta = Math.max(input.esperados - 1, 1);
    const elegivel = input.esperados > 0;
    return {
      realizados: realizados.size,
      regularizadosElegiveis: regularizados.size,
      regularizadosConsiderados: considerados,
      totalQuitados: total,
      esperados: elegivel ? input.esperados : 0,
      meta,
      elegivel,
      limiteRegularizados: 12,
      completo: elegivel && total >= meta,
      texto: elegivel ? `${Math.min(total, meta)} de ${meta} passos` : "Sem encontros oficiais vencidos ainda",
    };
  },
}));

const duplaDoMentor = () => ({
  id: "dupla-1",
  turma: "T1",
  cronograma_id: "cron-1",
  status: "ativa",
  iniciada_em: null,
  trilha: "dpp",
  demanda: null,
  solicitacao_id: null,
  mentor: { id: servidor.me.id },
  mentorado: { id: "m-1" },
  supervisor: null,
  encontros: [],
  planos: [],
  recessos: [],
  encaminhamentos: [],
  notas: [],
  regularizacao: null,
});

beforeEach(() => {
  servidor.me = {
    id: "p-mentor",
    role: "mentor_dpp",
    papeis: ["mentor_dpp"],
    onboarded_em: "2026-01-01T12:00:00Z",
    cadastro_confirmado_em: "2026-01-01T12:00:00Z",
  };
  servidor.participantes = [];
  servidor.duplas = [duplaDoMentor()];
  servidor.cicloEventos = [];
  servidor.jovemDuplas = [];
  servidor.previa.mockReset();
  servidor.previa.mockResolvedValue({ numeros: [], quantidade: 0, s0: 0 });
  servidor.statusAnistia.mockReset();
  servidor.statusAnistia.mockResolvedValue({ status: "nenhuma", anuladaEm: null });
});

describe("getDadosPaginaCampanhaAdulto — prévias de regularização", () => {
  it("mentor com dupla mas sem participação não paga prévia de anistia", async () => {
    const dados = await getDadosPaginaCampanhaAdulto();

    expect(dados?.vm.resumo.fase).toBe("inelegivel");
    expect(servidor.previa).not.toHaveBeenCalled();
  });

  it("participante com dupla busca a prévia autorizada da dupla", async () => {
    servidor.participantes = [
      {
        campanha_id: servidor.campanha.id,
        trilha: "mentor_com_dupla",
        s0: 0,
        kit_padrao_em: null,
        kit_completo_em: null,
        kit_completo_pendente_desde: null,
        em_revisao: false,
        entrega_status: null,
        entregue_em: null,
      },
    ];

    const dados = await getDadosPaginaCampanhaAdulto();

    expect(dados?.vm.resumo.fase).toBe("ativa");
    expect(servidor.previa).toHaveBeenCalledWith("dupla-1");
  });
});

describe("régua dinâmica do kit completo do jovem", () => {
  it("calcula esperados pelo calendário oficial vencido e ignora encontro futuro", async () => {
    servidor.me = {
      id: "jovem-1",
      role: "mentorado",
      papeis: ["mentorado"],
      onboarded_em: "2026-01-01T12:00:00Z",
      cadastro_confirmado_em: "2026-01-01T12:00:00Z",
    };
    servidor.participantes = [
      {
        campanha_id: servidor.campanha.id,
        trilha: "jovem",
        kit_padrao_em: null,
        kit_completo_em: null,
        kit_completo_pendente_desde: null,
        em_revisao: false,
        entrega_status: null,
        entregue_em: null,
      },
    ];
    servidor.jovemDuplas = [
      {
        id: "dupla-jovem-1",
        status: "ativa",
        trilha: "dpp",
        cronograma_id: "cron-1",
        iniciada_em: "2026-11-01",
        regularizacao: null,
      },
    ];
    const hoje = new Date();
    const dataRelativa = (dias: number) => {
      const data = new Date(hoje);
      data.setDate(data.getDate() + dias);
      return data.toISOString().slice(0, 10);
    };
    servidor.cicloEventos = [
      ...Array.from({ length: 13 }, (_, indice) => ({
        cronograma_id: "cron-1",
        tipo: "encontro",
        numero: indice + 1,
        data: dataRelativa(indice - 20),
      })),
      {
        cronograma_id: "cron-1",
        tipo: "encontro",
        numero: 14,
        data: dataRelativa(1),
      },
    ];

    const dados = await getDadosPaginaCampanhaJovem();

    expect(dados?.vm.resumo.progressoKitCompleto).toMatchObject({
      esperados: 13,
      meta: 12,
      elegivel: true,
    });
    expect(
      dados?.vm.resumo.kitCompleto.requisitos.find(
        (requisito) => requisito.chave === "jovem:encontros_esperados_menos_um"
      )
    ).toMatchObject({ titulo: "completar 12 encontros da dupla" });
  });
});

describe("getDadosWizardRegularizacao — agendamento real do passo", () => {
  it("classifica agendado futuro como agendado e expõe a data real, não 'sem agendamento'", async () => {
    const agendadoPara = new Date(Date.now() + 8 * 24 * 3_600_000).toISOString();
    const dataOficialPassada = new Date(Date.now() - 6 * 24 * 3_600_000)
      .toISOString()
      .slice(0, 10);
    servidor.cicloEventos = [
      {
        cronograma_id: "cron-1",
        tipo: "encontro",
        numero: 7,
        data: dataOficialPassada,
      },
    ];
    const dupla = {
      ...duplaDoMentor(),
      encontros: [
        {
          id: "enc-7",
          dupla_id: "dupla-1",
          numero: 7,
          data_hora: agendadoPara,
          realizado_em: null,
          duracao_min: 60,
          status: "agendado",
          origem: "plataforma",
          link: null,
          motivo_reagendamento: null,
        },
      ],
    };
    servidor.duplas = [dupla];
    servidor.previa.mockResolvedValue({ numeros: [7], quantidade: 1, s0: 1 });

    const dados = await getDadosWizardRegularizacao("dupla-1");

    expect(dados?.passos).toHaveLength(1);
    expect(dados?.passos[0]).toMatchObject({
      numero: 7,
      situacao: "agendado",
      agendadoPara,
    });
  });

  it.each([
    {
      nome: "data passada",
      status: "agendado",
      dataHora: new Date(Date.now() - 24 * 3_600_000).toISOString(),
      situacao: "agendado_vencido",
      expoeData: false,
    },
    {
      nome: "data nula",
      status: "agendado",
      dataHora: null,
      situacao: "sem_agendamento",
      expoeData: false,
    },
    {
      nome: "remarcado futuro",
      status: "remarcado",
      dataHora: new Date(Date.now() + 5 * 24 * 3_600_000).toISOString(),
      situacao: "agendado",
      expoeData: true,
    },
    {
      nome: "status já fechado",
      status: "cancelado",
      dataHora: new Date(Date.now() + 5 * 24 * 3_600_000).toISOString(),
      situacao: "sem_agendamento",
      expoeData: false,
    },
  ])("matriz negativa do agendamento vivo: $nome", async (caso) => {
    const dataOficialPassada = new Date(Date.now() - 6 * 24 * 3_600_000)
      .toISOString()
      .slice(0, 10);
    servidor.cicloEventos = [
      {
        cronograma_id: "cron-1",
        tipo: "encontro",
        numero: 7,
        data: dataOficialPassada,
      },
    ];
    servidor.duplas = [
      {
        ...duplaDoMentor(),
        encontros: [
          {
            id: "enc-7",
            dupla_id: "dupla-1",
            numero: 7,
            data_hora: caso.dataHora,
            realizado_em: null,
            duracao_min: 60,
            status: caso.status,
            origem: "plataforma",
            link: null,
            motivo_reagendamento: null,
          },
        ],
      },
    ];
    servidor.previa.mockResolvedValue({ numeros: [7], quantidade: 1, s0: 1 });

    const dados = await getDadosWizardRegularizacao("dupla-1");

    expect(dados?.passos).toHaveLength(1);
    expect(dados?.passos[0]).toMatchObject({
      numero: 7,
      situacao: caso.situacao,
      agendadoPara: caso.expoeData ? caso.dataHora : null,
    });
  });
});

describe("getDadosWizardRegularizacao — bloqueio por anulação", () => {
  it("propaga bloqueio sem observação quando status é anulada, libera em viva/nenhuma e falha fechado em erro", async () => {
    servidor.previa.mockResolvedValue({ numeros: [2, 3], quantidade: 2, s0: 2 });
    servidor.statusAnistia.mockResolvedValue({
      status: "anulada",
      anuladaEm: "2026-12-06T14:00:00-03:00",
    });

    const bloqueado = await getDadosWizardRegularizacao("dupla-1");
    expect(servidor.statusAnistia).toHaveBeenCalledWith("dupla-1");
    expect(bloqueado?.bloqueadoPorAnulacao).toEqual({
      anuladaEm: "2026-12-06T14:00:00-03:00",
      observacao: null,
    });

    servidor.statusAnistia.mockResolvedValue({ status: "viva", anuladaEm: null });
    const viva = await getDadosWizardRegularizacao("dupla-1");
    expect(viva?.bloqueadoPorAnulacao).toBeNull();
    expect(viva?.passos.map((p) => p.numero)).toEqual([2, 3]);

    servidor.statusAnistia.mockResolvedValue({ status: "nenhuma", anuladaEm: null });
    const nenhuma = await getDadosWizardRegularizacao("dupla-1");
    expect(nenhuma?.bloqueadoPorAnulacao).toBeNull();

    servidor.statusAnistia.mockRejectedValue(new Error("RPC indisponível"));
    const erro = await getDadosWizardRegularizacao("dupla-1");
    expect(erro).toBeNull();
  });
});

/** Partes puras do adaptador de dados reais da campanha: flags de superfície
 *  e a marca alta monotônica inferida do ledger. */
describe("superficiesDe", () => {
  it("configuração aprovada liga as três superfícies", () => {
    expect(
      superficiesDe({ superficies: { equipe: true, jovem: true, estudio3d: true } })
    ).toEqual({ equipe: true, jovem: true, estudio3d: true });
  });

  it("ausente ou malformado mantém o padrão ligado", () => {
    expect(superficiesDe({ superficies: null })).toEqual({
      equipe: true,
      jovem: true,
      estudio3d: true,
    });
    expect(superficiesDe({ superficies: {} })).toEqual({
      equipe: true,
      jovem: true,
      estudio3d: true,
    });
  });

  it("kill switch por superfície desliga somente a chave marcada", () => {
    expect(superficiesDe({ superficies: { jovem: false } }).jovem).toBe(false);
    expect(superficiesDe({ superficies: { jovem: false } }).equipe).toBe(true);
    expect(superficiesDe({ superficies: { estudio3d: false } }).estudio3d).toBe(false);
    expect(superficiesDe({ superficies: { equipe: false } }).equipe).toBe(false);
  });
});

describe("marcoInferidoDoLedger", () => {
  it("s0 zero nunca infere resolvidos", () => {
    expect(marcoInferidoDoLedger(new Set(["regularizacao:zero"]), 0)).toBe(0);
  });

  it("marco de quitação total infere o estoque inteiro", () => {
    expect(marcoInferidoDoLedger(new Set(["regularizacao:zero"]), 8)).toBe(8);
  });

  it("marco percentual infere o mínimo inteiro daquele marco", () => {
    expect(marcoInferidoDoLedger(new Set(["regularizacao:75"]), 8)).toBe(6);
    expect(marcoInferidoDoLedger(new Set(["regularizacao:25"]), 5)).toBe(2);
  });

  it("o maior marco presente vence os menores", () => {
    expect(
      marcoInferidoDoLedger(new Set(["regularizacao:25", "regularizacao:100"]), 8)
    ).toBe(8);
  });

  it("primeiro resolvido infere ao menos um", () => {
    expect(marcoInferidoDoLedger(new Set(["regularizacao:primeiro"]), 8)).toBe(1);
  });

  it("ledger sem marcos de regularização não infere nada", () => {
    expect(marcoInferidoDoLedger(new Set(["base:termo", "habito:x"]), 8)).toBe(0);
  });
});

describe("hrefDocumentoProprioJovem", () => {
  it("termo do jovem pendente com token abre a assinatura direto", () => {
    expect(
      hrefDocumentoProprioJovem([
        { slug: "termo-mentorando", status: "pendente", token: "tok-termo" },
      ])
    ).toBe("/assinar/tok-termo");
  });

  it("autorização do responsável ou falta de token cai na âncora honesta da home", () => {
    expect(
      hrefDocumentoProprioJovem([
        { slug: "autorizacao-responsavel", status: "pendente", token: "tok-resp" },
      ])
    ).toBe("/jovem#docs-titulo");
    expect(
      hrefDocumentoProprioJovem([
        { slug: "termo-mentorando", status: "pendente", token: null },
      ])
    ).toBe("/jovem#docs-titulo");
    expect(
      hrefDocumentoProprioJovem([
        { slug: "termo-mentorando", status: "assinado", token: "tok-termo" },
      ])
    ).toBe("/jovem#docs-titulo");
  });
});


describe("hrefAnistiaNaFicha", () => {
  it("mentor da dupla e coordenação recebem entrada quando há elegíveis", () => {
    expect(
      hrefAnistiaNaFicha({
        duplaId: "dupla-1",
        papel: "mentor_da_dupla",
        quantidadeElegiveis: 2,
      })
    ).toBe("/campanha/anistia/dupla-1");
    expect(
      hrefAnistiaNaFicha({
        duplaId: "dupla-1",
        papel: "coordenacao",
        quantidadeElegiveis: 1,
      })
    ).toBe("/campanha/anistia/dupla-1");
  });

  it("supervisor/outro papel e estados sem elegíveis não inventam entrada", () => {
    for (const quantidadeElegiveis of [null, undefined, 0]) {
      expect(
        hrefAnistiaNaFicha({
          duplaId: "dupla-1",
          papel: "mentor_da_dupla",
          quantidadeElegiveis,
        })
      ).toBeNull();
    }
    expect(
      hrefAnistiaNaFicha({
        duplaId: "dupla-1",
        papel: "outro",
        quantidadeElegiveis: 3,
      })
    ).toBeNull();
  });
});


describe("acaoPassosKitCompletoJovem", () => {
  it("plano aberto aponta para a âncora real do combinado", () => {
    expect(acaoPassosKitCompletoJovem({ planoStatus: "proposto", podeCombinarPlano: false })).toEqual({
      rotulo: "Ver plano combinado",
      href: "/jovem/agenda#plano",
    });
  });

  it("sem plano, o portão de recuperação da agenda vira CTA de combinar", () => {
    expect(acaoPassosKitCompletoJovem({ planoStatus: null, podeCombinarPlano: true })).toEqual({
      rotulo: "Combinar o plano",
      href: "/jovem/agenda#plano",
    });
  });

  it("plano contestado usa rótulo de ação para recombinar", () => {
    expect(acaoPassosKitCompletoJovem({ planoStatus: "contestado", podeCombinarPlano: false })).toEqual({
      rotulo: "Combinar novo plano",
      href: "/jovem/agenda#plano",
    });
  });

  it("pendência do mentor/equipe não inventa CTA nem link de regularização", () => {
    expect(acaoPassosKitCompletoJovem({ planoStatus: null, podeCombinarPlano: false })).toBeNull();
  });
});
