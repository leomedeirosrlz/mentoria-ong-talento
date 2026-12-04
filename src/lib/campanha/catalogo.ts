import type { TrilhaCampanha } from "./types";

export type AcaoCatalogoCampanha = {
  chave: string;
  titulo: string;
  bloco: "base" | "regularizacao" | "papel" | "habito" | "participacao" | "fechamento";
  pontos: number;
  condicional?: boolean;
};

const BASE_ADULTA: AcaoCatalogoCampanha[] = [
  {
    chave: "base:acesso_onboarding",
    titulo: "Concluir acesso e onboarding",
    bloco: "base",
    pontos: 20,
  },
  {
    chave: "base:termo",
    titulo: "Assinar o termo",
    bloco: "base",
    pontos: 30,
  },
  {
    chave: "base:perfil",
    titulo: "Completar o perfil",
    bloco: "base",
    pontos: 15,
  },
];

const REGULARIZACAO: AcaoCatalogoCampanha = {
  chave: "regularizacao:estoque",
  titulo: "Resolver o estoque de pendências",
  bloco: "regularizacao",
  pontos: 60,
};

const HABITO: AcaoCatalogoCampanha = {
  chave: "habito:registro_em_dia",
  titulo: "Registrar encontro em até 24 horas",
  bloco: "habito",
  pontos: 40,
};

const FEEDBACK: AcaoCatalogoCampanha = {
  chave: "fechamento:feedback",
  titulo: "Enviar o feedback final",
  bloco: "fechamento",
  pontos: 5,
};

const PRONTIDAO: AcaoCatalogoCampanha = {
  chave: "papel:disponibilidade",
  titulo: "Preencher disponibilidade",
  bloco: "papel",
  pontos: 15,
};

const GRADE_ESPECIALISTA: AcaoCatalogoCampanha = {
  chave: "papel:grade_especialista",
  titulo: "Preencher a grade de atendimento",
  bloco: "papel",
  pontos: 20,
};

const JOVEM: AcaoCatalogoCampanha[] = [
  {
    chave: "jovem:onboarding",
    titulo: "Concluir onboarding",
    bloco: "base",
    pontos: 20,
  },
  {
    chave: "jovem:disponibilidade",
    titulo: "Preencher disponibilidade",
    bloco: "papel",
    pontos: 15,
  },
  {
    chave: "jovem:documento_proprio",
    titulo: "Assinar o documento próprio",
    bloco: "base",
    pontos: 20,
  },
  {
    chave: "jovem:avaliacao_encontro",
    titulo: "Avaliar o primeiro encontro da janela",
    bloco: "participacao",
    pontos: 10,
    condicional: true,
  },
  {
    chave: "jovem:feedback",
    titulo: "Enviar o feedback final",
    bloco: "fechamento",
    pontos: 5,
  },
];

/** Catálogo aplicável à trilha. O teto nunca é digitado: é a soma dos itens
 *  aplicáveis, com a avaliação do jovem fora do denominador quando não há
 *  encontro avaliável. */
export function acoesDaTrilha(
  trilha: TrilhaCampanha,
  opts: { temEncontroAvaliavel?: boolean } = {}
): AcaoCatalogoCampanha[] {
  if (trilha === "jovem") {
    return JOVEM.filter(
      (acao) => !acao.condicional || opts.temEncontroAvaliavel === true
    );
  }
  const acoes = [...BASE_ADULTA, FEEDBACK];
  if (trilha === "mentor_sem_dupla") acoes.splice(3, 0, PRONTIDAO);
  if (trilha === "especialista") acoes.splice(3, 0, GRADE_ESPECIALISTA);
  if (trilha === "mentor_com_dupla" || trilha === "hibrido_com_dupla") {
    acoes.splice(3, 0, REGULARIZACAO, HABITO);
  }
  if (trilha === "hibrido_com_dupla") acoes.splice(-1, 0, GRADE_ESPECIALISTA);
  return acoes;
}

export function tetoDaTrilha(
  trilha: TrilhaCampanha,
  opts: { temEncontroAvaliavel?: boolean } = {}
): number {
  return acoesDaTrilha(trilha, opts).reduce((total, acao) => total + acao.pontos, 0);
}

export const TETOS_CALCULADOS = {
  mentor_com_dupla: tetoDaTrilha("mentor_com_dupla"),
  mentor_sem_dupla: tetoDaTrilha("mentor_sem_dupla"),
  especialista: tetoDaTrilha("especialista"),
  hibrido_com_dupla: tetoDaTrilha("hibrido_com_dupla"),
  jovem_com_avaliacao: tetoDaTrilha("jovem", { temEncontroAvaliavel: true }),
  jovem_sem_avaliacao: tetoDaTrilha("jovem", { temEncontroAvaliavel: false }),
} as const;
