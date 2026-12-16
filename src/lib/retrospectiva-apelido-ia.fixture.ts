// Fixtures do apelido por modelo: carga de uma jovem com uma dupla, dois
// assuntos e a persona de regra "estudos".
import type { DadosRetrospectiva } from "./retrospectiva";
import type { RetroCarga } from "./retrospectiva-carga";
import { comporEdicaoRetrospectiva } from "./retrospectiva-edicao";
import type { Trilha } from "./types";

const PERSONA = {
  id: "estudos",
  nome: "Caça-porquês",
  frase: "Vocês conversaram bastante sobre o que aprender e como estudar.",
};

export function dadosComPersona(): DadosRetrospectiva {
  const encontros = [1, 2, 3].map((numero) => ({
    numero,
    data: `2026-03-0${numero}`,
    tema: "Conversa livre com a Maria sobre o bairro",
    avaliacao: null,
    trechos: [],
  }));
  return {
    inicioTurma: null,
    conversas: {
      assuntos: [
        { id: "estudos", tema: "Estudos", encontros: 2, numeros: [1, 2] },
        { id: "carreira", tema: "Carreira", encontros: 1, numeros: [3] },
      ],
      persona: PERSONA,
    },
    fase: "parcial",
    desbloqueada: false,
    resumo: {
      mentorNome: "Marta Mentor",
      mentoradoNome: "Ana Silva",
      trilha: "dpp",
      status: "ativa",
      inicio: "2026-02-12",
      fim: null,
      realizados: 3,
      total: 16,
      esperados: 3,
      mediaAvaliacao: null,
      ultimosRegistros: [],
      combinadosFeitos: 0,
      combinadosTotal: 0,
      pdm: null,
      avaliacaoJovem: null,
    },
    encontros,
    combinados: [],
    roda: null,
    checklist: null,
    pdm: null,
    starSeries: null,
  } as unknown as DadosRetrospectiva;
}

export function cargaComPersona(duplaId = "d1"): RetroCarga {
  const edicao = comporEdicaoRetrospectiva(
    [
      {
        origem: {
          duplaId,
          trilha: "dpp" as Trilha,
          status: "ativa" as const,
          iniciadaEm: "2026-02-01",
          encerradaEm: null,
        },
        dados: dadosComPersona(),
        papel: "jovem",
      },
    ],
    { leitorId: "leitor-1", papel: "jovem" },
  );
  return {
    leitorId: "leitor-1",
    papel: "jovem",
    fase: edicao.fase,
    multiJornada: edicao.multiJornada,
    momentos: [],
    edicao,
    jornadas: edicao.jornadas.map((bloco) => ({
      origem: bloco.origem,
      duplaId: bloco.duplaId,
      trilha: bloco.trilha,
      fase: bloco.fase,
      dados: dadosComPersona(),
      momentos: bloco.momentos,
      minutosEmDupla: null,
    })),
  } as unknown as RetroCarga;
}

