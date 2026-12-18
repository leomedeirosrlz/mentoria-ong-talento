import { conversasDaDupla } from "@/lib/retrospectiva-conversas";
import {
  bilheteDaLiza,
  escolherFato,
  fatosDaAtividade,
} from "@/lib/retrospectiva-atividade";
import { COMPETENCIAS_MENTOR, type RodaDaVida } from "@/lib/forms/schema";
import { COMPETENCIAS_CURTAS } from "@/lib/retrospectiva-competencias";
import type { DadosRetrospectiva } from "@/lib/retrospectiva";
import {
  comporEdicaoRetrospectiva,
  type JornadaEdicaoInput,
} from "@/lib/retrospectiva-edicao";
import {
  momentosRetrospectiva,
  type RetroMomento,
} from "@/lib/retrospectiva-momentos";
import {
  montarSequenciaDaEdicao,
  type CenaSpec,
} from "@/lib/retrospectiva-edicao-cenas";
import type {
  DadosStories,
  EncontroStory,
  AreaRodaStory,
  CombinadoStory,
} from "@/lib/retrospectiva-stories";

export type EstadoDemoRetro = "completo" | "comecando" | "poster";
export type ModoDemoAgregado =
  "agregado-jovem" | "agregado-mentor" | "breve-jovem" | "breve-mentor";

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
  { numero: 1, temas: ["pdm"] },
  { numero: 3, temas: ["pdm"] },
  { numero: 4, temas: ["carreira"] },
  { numero: 5, temas: ["carreira"] },
  { numero: 6, temas: ["estudos"] },
  { numero: 7, temas: ["carreira"] },
  { numero: 8, temas: ["estudos"] },
  { numero: 10, temas: ["relacionamentos"] },
  { numero: 12, temas: ["carreira"] },
  { numero: 13, temas: ["pdm"] },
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

export function normalizarEstadoDemo(
  valor?: string | string[],
): EstadoDemoRetro {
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

  const encontros = comecando
    ? ENCONTROS_BIA_2026.slice(0, 1)
    : ENCONTROS_BIA_2026;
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
      destaque: comecando
        ? null
        : escolherFato(
            fatosDaAtividade(
              [
                "2026-10-06",
                "2026-10-14",
                "2026-10-20",
                "2026-10-29",
                "2026-11-06",
              ].map((d) => d + "T17:00:00Z"),
              4,
              { areas: RODA_BIA },
            ),
          ),
      liza: bilheteDaLiza(
        liza === "sem-dados"
          ? null
          : liza === "pouco"
            ? 2
            : comecando || liza === "sem-conversa"
              ? 0
              : 18,
        true,
      ),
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
  if (
    bruto === "agregado-jovem" ||
    bruto === "agregado-mentor" ||
    bruto === "breve-jovem" ||
    bruto === "breve-mentor"
  )
    return bruto;
  return null;
}

// Começo e fim do checklist de competências do mentor: quatro viraram
// "já faço bem", quatro já eram, uma recuou e uma segue em desenvolvimento.
const AUTOAVALIACAO_DEMO: readonly (readonly [boolean, boolean])[] = [
  [true, true],
  [false, true],
  [false, true],
  [true, true],
  [true, true],
  [false, false],
  [true, true],
  [true, false],
  [false, true],
  [false, true],
];

// Dados fictícios da demo. Só os instrumentos já preenchidos entram como
// momentos prontos. Roteiro, datas, capítulos e cartaz passam pela geração real.
function instrumentosDemo(mentor: boolean): RetroMomento[] {
  return mentor
    ? [
        {
          tipo: "sentimentos",
          papel: "mentor",
          n: 10,
          media: 4.8,
          trajetoria: null,
          temasTop: [],
          sentimentoTop: null,
          pctAvanceiSim: null,
        },
        {
          // Como sai do lote com RETROSPECTIVA_NOTAS_IA=1 depois da revisão:
          // título e resumo escritos a partir das notas internas.
          tipo: "registros",
          sessao: false,
          origem: "resumo-notas",
          encontros: [
            {
              numero: 4,
              trechos: [
                {
                  rotulo: "Metas mais curtas",
                  texto:
                    "Vocês trocaram a pauta longa por duas metas semanais curtas, e a autonomia destravou.",
                },
              ],
            },
            {
              numero: 8,
              trechos: [
                {
                  rotulo: "Ensaio em voz alta",
                  texto:
                    "O ensaio em voz alta tirou o peso da entrevista e deu mais segurança para o próximo passo.",
                },
              ],
            },
          ],
        },
        {
          tipo: "competencias",
          jaFacoBemInicio: 5,
          jaFacoBemFim: 8,
          total: 10,
          // Marcações fictícias nas dez competências oficiais do checklist.
          itens: COMPETENCIAS_MENTOR.map((rotulo, i) => ({
            id: `comp_${i + 1}`,
            rotulo,
            curto: COMPETENCIAS_CURTAS[i],
            inicio: AUTOAVALIACAO_DEMO[i][0],
            fim: AUTOAVALIACAO_DEMO[i][1],
          })),
        },
      ]
    : [
        {
          tipo: "sentimentos",
          papel: "jovem",
          n: 7,
          media: 4.7,
          trajetoria: { primeiro: 4, ultimo: 5 },
          temasTop: ["Carreira", "Estudos", "Autoconfiança"],
          sentimentoTop: "confiante",
          pctAvanceiSim: 86,
          avancei: { sim: 6, de: 7 },
        },
        {
          tipo: "roda",
          inicial: rodaDemoDe("inicial"),
          formal: rodaDemoDe("formal"),
          deltas: [
            { id: "carreira", label: "Carreira", de: 4, para: 8 },
            { id: "proposito", label: "Propósito", de: 5, para: 9 },
            { id: "comunicacao", label: "Comunicação", de: 5, para: 8 },
          ],
        },
        {
          tipo: "plano",
          atingidas: 3,
          total: 4,
          lista: [
            {
              titulo: "Finalizar a primeira versão do currículo",
              atingidaEm: "2026-04-10",
            },
            {
              titulo: "Completar a trilha básica de lógica e SQL",
              atingidaEm: "2026-05-22",
            },
            {
              titulo: "Participar de duas entrevistas simuladas",
              atingidaEm: "2026-06-18",
            },
          ],
          andamento: ["Conseguir o primeiro estágio em dados"],
          visao:
            "Construir minha entrada em tecnologia com consistência, aprendendo em equipe e apoiando outros jovens depois.",
        },
      ];
}

const MENTORIA = [
  ["02-12", "Primeiros planos e expectativas"],
  ["02-26", "Mapa da rotina"],
  ["03-12", "Forças e interesses"],
  ["03-26", "Estudos e carreira"],
  ["04-16", "Conversa sobre primeiro emprego"],
  ["05-07", "Currículo"],
  ["05-28", "Vagas de estágio"],
  ["06-18", "Simulação de entrevista"],
];
const PRATICA = [
  ["02-10", "Acordo de trabalho e expectativas"],
  ["03-03", "Rotina de estudos"],
  ["03-17", "Escolhas de carreira"],
  ["04-07", "Construção do plano de estudos"],
  ["04-21", "Primeiro emprego"],
  ["05-05", "Currículo"],
  ["05-26", "Preparação para entrevista"],
  ["06-16", "Simulação de entrevista técnica"],
  ["06-30", "Portfólio"],
  ["07-14", "Vagas de estágio"],
  ["08-04", "Próximos passos"],
  ["08-22", "Fechamento da etapa"],
];
const SEGUNDA_ETAPA = [
  "Projetos pessoais",
  "Organização da semana",
  "Revisão do currículo",
  "Pesquisa de vagas",
  "Portfólio",
  "Escolhas de carreira",
];
const ESPECIALISTA = [
  "Estrutura de caso para portfólio",
  "Revisão de interface e código",
  "Apresentação técnica em 10 minutos",
  "Publicação final e próximos passos",
];

export function obterCenasAgregadasDemo(modo: ModoDemoAgregado): CenaSpec[] {
  const mentor = modo.endsWith("mentor");
  const breve = modo.startsWith("breve");
  const papel = mentor ? "mentor" : "jovem";
  const leitorId = "demo-" + papel;
  const etapas = breve
    ? [["02-03", "02-19", "03-07", "03-17"].map((d) => [d, ""])]
    : [
        mentor ? PRATICA : MENTORIA,
        (mentor
          ? ["09-03", "09-18", "10-02", "10-16", "11-06", "11-20"]
          : ["07-09", "07-30", "08-20", "09-10", "10-01", "10-29"]
        ).map((d, i) => [d, SEGUNDA_ETAPA[i]]),
        (mentor
          ? ["10-08", "10-22", "11-05", "11-24"]
          : ["09-17", "10-08", "10-29", "11-19"]
        ).map((d, i) => [d, ESPECIALISTA[i]]),
      ];
  const jornadas = etapas.map((etapa, indice): JornadaEdicaoInput => {
    const trilha = indice === 2 ? "especialista" : "dpp";
    const fase = indice === 1 ? "parcial" : "completa";
    const status = indice === 1 ? "ativa" : "concluida";
    const encontros = etapa.map(([dia, tema], i) => ({
      numero: i + 1,
      data: "2026-" + dia,
      tema: tema || null,
      avaliacao: null,
      trechos: [],
    }));
    const inicio = breve ? "2026-01-06" : encontros[0].data;
    const fim = indice === 1 || breve ? null : encontros.at(-1)!.data;
    const lista = breve
      ? []
      : mentor && indice === 1
        ? [
            "Revisar o cronograma de estudos da semana",
            "Organizar o portfólio com projetos recentes",
            "Preparar três perguntas para a conversa de área",
            "Definir metas realistas para o trimestre",
          ]
        : !mentor && indice === 0
          ? [
              "Montar meu currículo",
              "Treinar apresentação para entrevista",
              "Separar duas tardes fixas para estudo",
            ]
          : [];
    const dados: DadosRetrospectiva = {
      fase,
      encontros,
      desbloqueada: true,
      // A turma da primeira mentoria abriu dez dias antes do primeiro encontro.
      inicioTurma: !breve && indice === 0 ? "2026-02-02" : null,
      conversas: conversasDaDupla(encontros),
      resumo: {
        mentorNome: mentor ? "Carlos" : ["Rafael", "Marina", "Lucas"][indice],
        mentoradoNome: mentor ? "a jovem" : "Bia",
        trilha,
        status,
        inicio,
        fim,
        realizados: encontros.length,
        total: breve || indice === 2 ? 4 : 16,
        esperados: trilha === "dpp" ? encontros.length : null,
        mediaAvaliacao: null,
        ultimosRegistros: [],
        combinadosFeitos: lista.length,
        combinadosTotal: lista.length ? lista.length + 1 : 0,
        pdm: null,
        avaliacaoJovem: null,
      },
      combinados: [],
      roda: null,
      checklist: null,
      pdm: null,
      starSeries: null,
    };
    const momentos = momentosRetrospectiva(dados, { papel });
    if (!breve && indice === 0) momentos.push(...instrumentosDemo(mentor));
    if (lista.length)
      momentos.push({
        tipo: "combinados",
        feitos: lista.length,
        total: lista.length + 1,
        lista,
      });
    return {
      origem: {
        duplaId: "demo-" + indice,
        trilha,
        status,
        iniciadaEm: inicio,
        encerradaEm: fim,
      },
      dados,
      momentos,
      papel,
    };
  });
  const edicao = comporEdicaoRetrospectiva(jornadas, { leitorId, papel });
  return montarSequenciaDaEdicao({
    leitorId,
    papel,
    edicao,
    fase: edicao.fase,
    multiJornada: edicao.multiJornada,
    momentos: edicao.stories.map((s) => s.momento),
    // Duração registrada de cada sessão, somada por capítulo.
    jornadas: edicao.jornadas.map((bloco, indice) => ({
      ...bloco,
      minutosEmDupla: breve
        ? 240
        : (mentor ? [780, 360, 240] : [540, 390, 230])[indice],
    })),
  }).cenas;
}
