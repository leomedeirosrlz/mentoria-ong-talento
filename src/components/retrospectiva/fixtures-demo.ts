import { conversasDaDupla } from "@/lib/retrospectiva-conversas";

import { bilheteDaLiza, escolherFato, fatosDaAtividade } from "@/lib/retrospectiva-atividade";
import type { DadosStories, EncontroStory, AreaRodaStory, CombinadoStory } from "@/lib/retrospectiva-stories";

export type EstadoDemoRetro = "completo" | "comecando" | "poster";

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
