import { conversasDaDupla } from "@/lib/retrospectiva-conversas";
import { bilheteDaLiza, escolherFato, fatosDaAtividade } from "@/lib/retrospectiva-atividade";
import type { RodaDaVida } from "@/lib/forms/schema";
import type { CenaSpec } from "@/lib/retrospectiva-edicao-cenas";
import type { DadosStories, EncontroStory, AreaRodaStory, CombinadoStory } from "@/lib/retrospectiva-stories";

export type EstadoDemoRetro = "completo" | "comecando" | "poster";
export type ModoDemoAgregado = "agregado-jovem" | "agregado-mentor";

const ENCONTROS_BIA_2026: EncontroStory[] = [
  {
    numero: 1,
    dataIso: "2026-02-12",
    dataCurta: "12 de fevereiro",
    mesAno: "fev. 2026",
    tema: "Primeiros planos e expectativas",
    notaCurta: "Onde tudo começou entre vocês.",
  },
  {
    numero: 2,
    dataCurta: "26 de fevereiro",
    mesAno: "fev. 2026",
    tema: "Mapa da minha rotina",
  },
  {
    numero: 3,
    dataCurta: "12 de março",
    mesAno: "mar. 2026",
    tema: "Forças e interesses",
  },
  {
    numero: 4,
    dataCurta: "2 de abril",
    mesAno: "abr. 2026",
    tema: "Primeiro rascunho do currículo",
  },
  {
    numero: 5,
    dataCurta: "16 de abril",
    mesAno: "abr. 2026",
    tema: "Conversa sobre primeiro emprego",
  },
  {
    numero: 6,
    dataCurta: "7 de maio",
    mesAno: "mai. 2026",
    tema: "Organizando os estudos da semana",
  },
  {
    numero: 7,
    dataCurta: "18 de junho",
    mesAno: "jun. 2026",
    tema: "Simulação de entrevista",
    notaCurta: "O treino que destravou a fala.",
  },
  {
    numero: 8,
    dataCurta: "2 de julho",
    mesAno: "jul. 2026",
    tema: "Balanço do primeiro semestre",
  },
  {
    numero: 9,
    dataCurta: "6 de agosto",
    mesAno: "ago. 2026",
    tema: "Portfólio e projetos reais",
  },
  {
    numero: 10,
    dataCurta: "20 de agosto",
    mesAno: "ago. 2026",
    tema: "Comunicação em grupo",
  },
  {
    numero: 11,
    dataCurta: "10 de setembro",
    mesAno: "set. 2026",
    tema: "Conversa sobre emprego e metas",
  },
  {
    numero: 12,
    dataCurta: "8 de outubro",
    mesAno: "out. 2026",
    tema: "Revisão do plano de carreira",
  },
  {
    numero: 13,
    dataCurta: "29 de outubro",
    mesAno: "out. 2026",
    tema: "Preparando os próximos passos",
  },
  {
    numero: 14,
    dataCurta: "19 de novembro",
    mesAno: "nov. 2026",
    tema: "Fechamento do ano em dupla",
  },
];

// Marcações fictícias da jovem na mesma edição de demonstração que os temas do mentor.
const AVALIACOES_BIA = [
  { numero: 1, temas: ["pdm"] }, { numero: 3, temas: ["pdm"] },
  { numero: 4, temas: ["carreira"] }, { numero: 5, temas: ["carreira"] },
  { numero: 6, temas: ["estudos"] }, { numero: 7, temas: ["carreira"] },
  { numero: 8, temas: ["estudos"] }, { numero: 10, temas: ["relacionamentos"] },
  { numero: 12, temas: ["carreira"] }, { numero: 13, temas: ["pdm"] },
];

const COMBINADOS_BIA: CombinadoStory[] = [
  {
    id: "comb-curriculo",
    titulo: "Montar meu currículo",
    status: "feito",
    registradoEm: "abr. 2026",
  },
  {
    id: "comb-entrevista",
    titulo: "Treinar apresentação para entrevista",
    status: "feito",
    registradoEm: "jun. 2026",
  },
  {
    id: "comb-rotina",
    titulo: "Separar duas tardes fixas para estudo",
    status: "feito",
    registradoEm: "mai. 2026",
  },
  {
    id: "comb-portfolio",
    titulo: "Publicar meu portfólio atualizado",
    status: "em_aberto",
    registradoEm: "out. 2026",
  },
];

// Respeita áreas que cresceram, ficaram iguais ou oscilaram de forma honesta
const RODA_BIA: AreaRodaStory[] = [
  { id: "carreira", rotulo: "Carreira", inicial: 4, formal: 8 },
  { id: "estudos", rotulo: "Estudos", inicial: 6, formal: 8 },
  { id: "comunicacao", rotulo: "Comunicação", inicial: 5, formal: 8 },
  { id: "confianca", rotulo: "Autoconfiança", inicial: 5, formal: 8 },
  { id: "rotina", rotulo: "Rotina", inicial: 6, formal: 6 },
  { id: "saude", rotulo: "Bem-estar", inicial: 7, formal: 6 },
  { id: "relacoes", rotulo: "Relações", inicial: 7, formal: 8 },
  { id: "proposito", rotulo: "Propósito", inicial: 5, formal: 9 },
];

export function normalizarEstadoDemo(valor?: string | string[]): EstadoDemoRetro {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  if (bruto === "comecando" || bruto === "poster") return bruto;
  return "completo";
}

export function obterDadosRetroDemo(
  estado: EstadoDemoRetro,
  seedParam?: string | string[],
  liza?: string | string[],
): DadosStories {
  const seedBruta = Array.isArray(seedParam) ? seedParam[0] : seedParam;
  const seed =
    seedBruta && seedBruta.trim().length > 0
      ? seedBruta.trim()
      : "bia-turma1-2026";
  const comecando = estado === "comecando";

  const encontros = comecando ? ENCONTROS_BIA_2026.slice(0, 1) : ENCONTROS_BIA_2026;
  return {
    comecando,
    seed,
    nome: "Bia",
    turma: "Turma 1 · 2026",
    periodo: comecando ? "fev. de 2026" : "fev. a nov. de 2026",
    inicioTurma: "2026-02-02",
    conversas: conversasDaDupla(encontros, AVALIACOES_BIA),
    encontrosTotal: 16,
    encontrosRealizados: comecando ? 1 : 14,
    minutosEmDupla: (comecando ? 1 : 38) * 60,
    atividade: {
      destaque: comecando ? null : escolherFato(fatosDaAtividade(
        ["2026-10-06","2026-10-14","2026-10-20","2026-10-29","2026-11-06"].map(d => d + "T17:00:00Z"), 4, { areas: RODA_BIA })),
      liza: bilheteDaLiza(liza === "sem-dados" ? null : liza === "pouco" ? 2 : comecando || liza === "sem-conversa" ? 0 : 18, true),
    },
    encontros,
    combinados: comecando ? [] : COMBINADOS_BIA,
    roda: comecando
      ? null
      : {
          dataInicial: "fev. 2026",
          dataFormal: "nov. 2026",
          areas: RODA_BIA,
        },
  };
}

function rodaDemoDe(campo: "inicial" | "formal"): RodaDaVida {
  const pares = RODA_BIA.map((a) => ({
    id: a.id,
    label: a.rotulo,
    nota: a[campo],
  }));
  const soma = pares.reduce((acc, a) => acc + a.nota, 0);
  return {
    quadrantes: [
      { nome: "Pessoal e carreira", areas: pares.slice(0, 4) },
      { nome: "Rotina e propósito", areas: pares.slice(4) },
    ],
    media: Number((soma / pares.length).toFixed(1)),
    respondidas: pares.length,
    total: pares.length,
  };
}

export function normalizarModoAgregadoDemo(
  valor?: string | string[],
): ModoDemoAgregado | null {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  if (bruto === "agregado-jovem" || bruto === "agregado-mentor") return bruto;
  return null;
}

/** Fixtures agregadas multi-capítulo para auditoria visual e validação da Fase 2:
 *  - `agregado-jovem`: DPP + Rematch DPP + Trilha Especialista (com Roda, Plano+Visão, Combinados e Cartaz).
 *  - `agregado-mentor`: 2 duplas DPP + 1 Trilha Especialista (S1: zero nome de jovem, com Registros e Competências). */
export function obterCenasAgregadasDemo(modo: ModoDemoAgregado): CenaSpec[] {
  if (modo === "agregado-mentor") {
    return [
      {
        tipo: "momento",
        chave: "momento:0:capa:0",
        indiceCapitulo: 0,
        tipoMomento: "capa",
        momento: {
          tipo: "capa",
          jovem: null,
          mentor: "Carlos",
          trilha: "dpp",
          inicio: "2026-02-10",
          fim: "2026-08-22",
          fase: "completa",
          emAndamento: false,
        },
      },
      {
        tipo: "conector",
        chave: "conector:0:abertura",
        indiceCapitulo: 0,
        juncao: "abertura",
        bibliotecaId: "demo-mentor-abertura-0",
        texto: "A primeira etapa do ano começou com escuta atenta e ritmo constante.",
      },
      {
        tipo: "momento",
        chave: "momento:0:numeros:0",
        indiceCapitulo: 0,
        tipoMomento: "numeros",
        momento: {
          tipo: "numeros",
          realizados: 12,
          total: 16,
          duracao: { dias: 193, semanas: 28, meses: 6 },
          sessao: false,
        },
      },
      {
        tipo: "momento",
        chave: "momento:0:trilha:0",
        indiceCapitulo: 0,
        tipoMomento: "trilha",
        momento: {
          tipo: "trilha",
          total: 16,
          sessao: false,
          encontros: [
            { numero: 1, data: "2026-02-10", tema: "Acordo de trabalho e expectativas", avaliacao: null },
            { numero: 4, data: "2026-04-07", tema: "Construção do plano de estudos", avaliacao: null },
            { numero: 8, data: "2026-06-16", tema: "Simulação de entrevista técnica", avaliacao: null },
            { numero: 12, data: "2026-08-22", tema: "Fechamento da etapa", avaliacao: null },
          ],
        },
      },
      {
        tipo: "momento",
        chave: "momento:0:sentimentos:0",
        indiceCapitulo: 0,
        tipoMomento: "sentimentos",
        momento: {
          tipo: "sentimentos",
          papel: "mentor",
          n: 10,
          media: 4.8,
          trajetoria: null,
          temasTop: [],
          sentimentoTop: null,
          pctAvanceiSim: null,
        },
      },
      {
        tipo: "momento",
        chave: "momento:0:registros:0",
        indiceCapitulo: 0,
        tipoMomento: "registros",
        momento: {
          tipo: "registros",
          sessao: false,
          encontros: [
            {
              numero: 4,
              trechos: [
                {
                  rotulo: "Ponto de virada",
                  texto: "Quando trocamos a pauta longa por duas metas semanais curtas, a autonomia destravou.",
                },
              ],
            },
            {
              numero: 8,
              trechos: [
                {
                  rotulo: "Prática",
                  texto: "O ensaio em voz alta tirou o peso da entrevista e trouxe segurança concreta para o próximo passo.",
                },
              ],
            },
          ],
        },
      },
      {
        tipo: "momento",
        chave: "momento:0:competencias:0",
        indiceCapitulo: 0,
        tipoMomento: "competencias",
        momento: {
          tipo: "competencias",
          jaFacoBemInicio: 5,
          jaFacoBemFim: 9,
          total: 12,
        },
      },
      {
        tipo: "momento",
        chave: "momento:0:final:0",
        indiceCapitulo: 0,
        tipoMomento: "final",
        momento: {
          tipo: "final",
          jovem: null,
          mentor: "Carlos",
          papel: "mentor",
          fase: "completa",
          emAndamento: false,
        },
      },
      // Capítulo 1: segunda dupla DPP
      {
        tipo: "momento",
        chave: "momento:1:capa:0",
        indiceCapitulo: 1,
        tipoMomento: "capa",
        momento: {
          tipo: "capa",
          jovem: null,
          mentor: "Carlos",
          trilha: "dpp",
          inicio: "2026-09-03",
          fim: "2026-11-20",
          fase: "parcial",
          emAndamento: true,
        },
      },
      {
        tipo: "conector",
        chave: "conector:1:abertura",
        indiceCapitulo: 1,
        juncao: "abertura",
        bibliotecaId: "demo-mentor-abertura-1",
        texto: "Outro ciclo começou em setembro, trazendo novas perguntas para a sua prática.",
      },
      {
        tipo: "momento",
        chave: "momento:1:numeros:0",
        indiceCapitulo: 1,
        tipoMomento: "numeros",
        momento: {
          tipo: "numeros",
          realizados: 6,
          total: 16,
          duracao: { dias: 78, semanas: 11, meses: 3 },
          sessao: false,
        },
      },
      {
        tipo: "momento",
        chave: "momento:1:combinados:0",
        indiceCapitulo: 1,
        tipoMomento: "combinados",
        momento: {
          tipo: "combinados",
          feitos: 4,
          total: 5,
          lista: [
            "Revisar o cronograma de estudos da semana",
            "Organizar o portfólio com projetos recentes",
            "Preparar três perguntas para a conversa de área",
            "Definir metas realistas para o trimestre",
          ],
        },
      },
      {
        tipo: "momento",
        chave: "momento:1:final:0",
        indiceCapitulo: 1,
        tipoMomento: "final",
        momento: {
          tipo: "final",
          jovem: null,
          mentor: "Carlos",
          papel: "mentor",
          fase: "parcial",
          emAndamento: true,
        },
      },
      // Capítulo 2: Trilha especialista
      {
        tipo: "momento",
        chave: "momento:2:capa:0",
        indiceCapitulo: 2,
        tipoMomento: "capa",
        momento: {
          tipo: "capa",
          jovem: null,
          mentor: "Carlos",
          trilha: "especialista",
          inicio: "2026-10-08",
          fim: "2026-11-24",
          fase: "completa",
          emAndamento: false,
        },
      },
      {
        tipo: "conector",
        chave: "conector:2:abertura",
        indiceCapitulo: 2,
        juncao: "abertura",
        bibliotecaId: "demo-mentor-abertura-2",
        texto: "Na trilha especialista, o foco foi direto ao ponto técnico em sessões objetivas.",
      },
      {
        tipo: "momento",
        chave: "momento:2:numeros:0",
        indiceCapitulo: 2,
        tipoMomento: "numeros",
        momento: {
          tipo: "numeros",
          realizados: 4,
          total: 4,
          duracao: { dias: 47, semanas: 7, meses: 2 },
          sessao: true,
        },
      },
      {
        tipo: "conector",
        chave: "conector:2:fecho",
        indiceCapitulo: 2,
        juncao: "fecho",
        bibliotecaId: "demo-mentor-fecho-2",
        texto: "Cada conversa sustentada com presença deixou repertório real para quem passou por aqui.",
      },
      {
        tipo: "card",
        chave: "card:final",
        indiceCapitulo: null,
        payload: {
          papel: "mentor",
          nome: null,
          realizados: 22,
          encontrosDpp: 18,
          sessoesEspecialista: 4,
          periodo: { inicio: "2026-02-10", fim: "2026-11-24" },
          fase: "completa",
          rotuloFase: "Ciclo concluído",
        },
      },
    ];
  }

  // agregado-jovem: Cap 0 DPP + Cap 1 Rematch DPP + Cap 2 Trilha Especialista
  return [
    {
      tipo: "momento",
      chave: "momento:0:capa:0",
      indiceCapitulo: 0,
      tipoMomento: "capa",
      momento: {
        tipo: "capa",
        jovem: "Bia",
        mentor: "Rafael",
        trilha: "dpp",
        inicio: "2026-02-12",
        fim: "2026-06-18",
        fase: "completa",
        emAndamento: false,
      },
    },
    {
      tipo: "conector",
      chave: "conector:0:abertura",
      indiceCapitulo: 0,
      juncao: "abertura",
      bibliotecaId: "demo-jovem-abertura-0",
      texto: "Tudo começou com as primeiras escolhas sobre rotina, estudos e direção.",
    },
    {
      tipo: "momento",
      chave: "momento:0:numeros:0",
      indiceCapitulo: 0,
      tipoMomento: "numeros",
      momento: {
        tipo: "numeros",
        realizados: 8,
        total: 16,
        duracao: { dias: 126, semanas: 18, meses: 4 },
        sessao: false,
      },
    },
    {
      tipo: "momento",
      chave: "momento:0:trilha:0",
      indiceCapitulo: 0,
      tipoMomento: "trilha",
      momento: {
        tipo: "trilha",
        total: 16,
        sessao: false,
        encontros: [
          { numero: 1, data: "2026-02-12", tema: "Primeiros planos e expectativas", avaliacao: null },
          { numero: 3, data: "2026-03-12", tema: "Forças e interesses", avaliacao: null },
          { numero: 5, data: "2026-04-16", tema: "Conversa sobre primeiro emprego", avaliacao: null },
          { numero: 7, data: "2026-06-18", tema: "Simulação de entrevista", avaliacao: null },
        ],
      },
    },
    {
      tipo: "momento",
      chave: "momento:0:sentimentos:0",
      indiceCapitulo: 0,
      tipoMomento: "sentimentos",
      momento: {
        tipo: "sentimentos",
        papel: "jovem",
        n: 7,
        media: 4.7,
        trajetoria: { primeiro: 4, ultimo: 5 },
        temasTop: ["Carreira", "Estudos", "Autoconfiança"],
        sentimentoTop: "confiante",
        pctAvanceiSim: 86,
      },
    },
    {
      tipo: "momento",
      chave: "momento:0:roda:0",
      indiceCapitulo: 0,
      tipoMomento: "roda",
      momento: {
        tipo: "roda",
        inicial: rodaDemoDe("inicial"),
        formal: rodaDemoDe("formal"),
        deltas: [
          { id: "carreira", label: "Carreira", de: 4, para: 8 },
          { id: "proposito", label: "Propósito", de: 5, para: 9 },
          { id: "comunicacao", label: "Comunicação", de: 5, para: 8 },
        ],
      },
    },
    {
      tipo: "momento",
      chave: "momento:0:plano:0",
      indiceCapitulo: 0,
      tipoMomento: "plano",
      momento: {
        tipo: "plano",
        atingidas: 3,
        total: 4,
        lista: [
          { titulo: "Finalizar a primeira versão do currículo", atingidaEm: "2026-04-10" },
          { titulo: "Completar a trilha básica de lógica e SQL", atingidaEm: "2026-05-22" },
          { titulo: "Participar de duas entrevistas simuladas", atingidaEm: "2026-06-18" },
        ],
        visao:
          "Construir minha entrada em tecnologia com consistência, aprendendo em equipe e apoiando outros jovens depois.",
      },
    },
    {
      tipo: "momento",
      chave: "momento:0:combinados:0",
      indiceCapitulo: 0,
      tipoMomento: "combinados",
      momento: {
        tipo: "combinados",
        feitos: 3,
        total: 4,
        lista: [
          "Montar meu currículo",
          "Treinar apresentação para entrevista",
          "Separar duas tardes fixas para estudo",
        ],
      },
    },
    // Capítulo 1: Rematch DPP
    {
      tipo: "momento",
      chave: "momento:1:capa:0",
      indiceCapitulo: 1,
      tipoMomento: "capa",
      momento: {
        tipo: "capa",
        jovem: "Bia",
        mentor: "Marina",
        trilha: "dpp",
        inicio: "2026-07-09",
        fim: "2026-10-29",
        fase: "parcial",
        emAndamento: true,
      },
    },
    {
      tipo: "conector",
      chave: "conector:1:abertura",
      indiceCapitulo: 1,
      juncao: "abertura",
      bibliotecaId: "demo-jovem-abertura-1",
      texto: "A caminhada ganhou um novo olhar no segundo semestre, levando adiante o que você já construiu.",
    },
    {
      tipo: "momento",
      chave: "momento:1:numeros:0",
      indiceCapitulo: 1,
      tipoMomento: "numeros",
      momento: {
        tipo: "numeros",
        realizados: 6,
        total: 16,
        duracao: { dias: 112, semanas: 16, meses: 4 },
        sessao: false,
      },
    },
    {
      tipo: "conector",
      chave: "conector:1:corpo",
      indiceCapitulo: 1,
      juncao: "corpo",
      bibliotecaId: "demo-jovem-corpo-1",
      texto: "Com ritmo mais maduro, as conversas saíram do rascunho e viraram entregas concretas.",
    },
    // Capítulo 2: Trilha Especialista
    {
      tipo: "momento",
      chave: "momento:2:capa:0",
      indiceCapitulo: 2,
      tipoMomento: "capa",
      momento: {
        tipo: "capa",
        jovem: "Bia",
        mentor: "Lucas",
        trilha: "especialista",
        inicio: "2026-09-17",
        fim: "2026-11-19",
        fase: "completa",
        emAndamento: false,
      },
    },
    {
      tipo: "conector",
      chave: "conector:2:abertura",
      indiceCapitulo: 2,
      juncao: "abertura",
      bibliotecaId: "demo-jovem-abertura-2",
      texto: "Na trilha especialista, você mergulhou na prática técnica de portfólio e produto.",
    },
    {
      tipo: "momento",
      chave: "momento:2:numeros:0",
      indiceCapitulo: 2,
      tipoMomento: "numeros",
      momento: {
        tipo: "numeros",
        realizados: 4,
        total: 4,
        duracao: { dias: 63, semanas: 9, meses: 2 },
        sessao: true,
      },
    },
    {
      tipo: "momento",
      chave: "momento:2:trilha:0",
      indiceCapitulo: 2,
      tipoMomento: "trilha",
      momento: {
        tipo: "trilha",
        total: 4,
        sessao: true,
        encontros: [
          { numero: 1, data: "2026-09-17", tema: "Estrutura de caso para portfólio", avaliacao: null },
          { numero: 2, data: "2026-10-08", tema: "Revisão de interface e código", avaliacao: null },
          { numero: 3, data: "2026-10-29", tema: "Apresentação técnica em 10 minutos", avaliacao: null },
          { numero: 4, data: "2026-11-19", tema: "Publicação final e próximos passos", avaliacao: null },
        ],
      },
    },
    {
      tipo: "conector",
      chave: "conector:2:fecho",
      indiceCapitulo: 2,
      juncao: "fecho",
      bibliotecaId: "demo-jovem-fecho-2",
      texto: "Cada etapa somou no seu repertório — e o que você construiu segue com você.",
    },
    {
      tipo: "card",
      chave: "card:final",
      indiceCapitulo: null,
      payload: {
        papel: "jovem",
        nome: "Bia",
        jornadas: 3,
        realizados: 18,
        encontrosDpp: 14,
        sessoesEspecialista: 4,
        periodo: { inicio: "2026-02-12", fim: "2026-11-19" },
        fase: "parcial",
        rotuloFase: "Jornada em andamento",
      },
    },
  ];
}
