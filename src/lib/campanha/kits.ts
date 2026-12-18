import type {
  BaseAdultaCampanha,
  EstadoKitCompletoAdultoInput,
  EstadoKitCompletoJovemInput,
  FatosJovemCampanha,
  ProgressoEncontrosJovemCampanha,
} from "./types";
import { textoFaltamRequisitos } from "./textos";
import { encontroEsperado, eventosDoCronograma } from "../ciclo";
import type { CicloEvento } from "../types";

export const LIMITE_REGULARIZADOS_KIT_COMPLETO_JOVEM = 12;

export type RequisitoKitCampanha = {
  chave: string;
  titulo: string;
  cumprido: boolean;
  /** Contexto curto e factual, ex.: "12 de 13 passos". */
  detalhe?: string;
};

export type EstadoKitCampanha = {
  nivel: "padrao" | "completo";
  requisitos: RequisitoKitCampanha[];
  cumpridos: number;
  total: number;
  completo: boolean;
  via: "regra" | "excecao" | null;
  proximoPasso: string | null;
  textoAcessivel: string;
};

export type ProgressoKitCompletoJovem = {
  /** |R|: números únicos com fato real. */
  realizados: number;
  /** |A \ R|: regularizados vivos ainda não realizados, antes do teto. */
  regularizadosElegiveis: number;
  /** min(|A \ R|, 12). */
  regularizadosConsiderados: number;
  /** |R| + min(|A \ R|, 12), sem teto de exibição. */
  totalQuitados: number;
  /** Encontros oficiais vencidos usados como régua desta pessoa. */
  esperados: number;
  /** Corte atual: esperados − 1, com piso 1. */
  meta: number;
  /** Sem encontro oficial vencido a régua ainda não abriu; o kit nunca completa por antecipação. */
  elegivel: boolean;
  limiteRegularizados: typeof LIMITE_REGULARIZADOS_KIT_COMPLETO_JOVEM;
  completo: boolean;
  /** Progresso em linguagem simples, sem fórmula nem termo interno. */
  texto: string;
};

function estadoKit(
  nivel: EstadoKitCampanha["nivel"],
  requisitos: RequisitoKitCampanha[],
  via: EstadoKitCampanha["via"] = null
): EstadoKitCampanha {
  const cumpridos = requisitos.filter((requisito) => requisito.cumprido).length;
  const faltantes = requisitos.filter((requisito) => !requisito.cumprido);
  const proximoPasso = faltantes[0]?.titulo ?? null;
  const resumoFaltantes = textoFaltamRequisitos(faltantes.map((r) => r.titulo));
  return {
    nivel,
    requisitos,
    cumpridos,
    total: requisitos.length,
    completo: faltantes.length === 0,
    via: faltantes.length === 0 ? via : null,
    proximoPasso,
    textoAcessivel:
      resumoFaltantes ?? `Todos os ${requisitos.length} passos cumpridos`,
  };
}

function requisitosBase(base: BaseAdultaCampanha): RequisitoKitCampanha[] {
  return [
    {
      chave: "base:acesso_onboarding",
      titulo: "concluir acesso e onboarding",
      cumprido: base.acessoOnboarding,
    },
    {
      chave: "base:termo",
      titulo: "assinar o termo",
      cumprido: base.termoAssinado,
    },
    {
      chave: "base:perfil",
      titulo: "completar o perfil",
      cumprido: base.perfilCompleto,
    },
  ];
}

export function estadoKitPadraoAdulto(base: BaseAdultaCampanha): EstadoKitCampanha {
  return estadoKit("padrao", requisitosBase(base), "regra");
}

/** Kit completo binário. A base obrigatória nunca é dispensada. A exceção
 *  auditada só cumpre o requisito operacional alternativo — obrigatório para
 *  mentor sem dupla e admitido em caso de justiça — sem apagar onboarding,
 *  termo, perfil ou uma dívida operacional atual. */
export function estadoKitCompletoAdulto(
  input: EstadoKitCompletoAdultoInput
): EstadoKitCampanha {
  const requisitos = requisitosBase(input.base);
  const excecaoConcedida = input.excecaoConcedida === true;

  if (input.trilha === "mentor_com_dupla" || input.trilha === "hibrido_com_dupla") {
    const estoqueZerado =
      input.estoque.s0 >= 0 && input.estoque.resolvidosAtual >= input.estoque.s0;
    const semDividaAtual = input.temDividaAtual === false;
    requisitos.push({
      chave: "estoque:zerado",
      titulo: "resolver as pendências da dupla",
      cumprido: estoqueZerado || excecaoConcedida,
    });
    requisitos.push({
      chave: "divida:sem_divida_atual",
      titulo: "manter a operação sem dívidas novas",
      cumprido: semDividaAtual,
    });
  } else if (input.trilha === "especialista") {
    const gradePreenchida = input.gradeEspecialistaPreenchida === true;
    requisitos.push({
      chave: "papel:grade_especialista",
      titulo: "preencher a grade de atendimento",
      cumprido: gradePreenchida || excecaoConcedida,
    });
  } else {
    requisitos.push({
      chave: "excecao:auditada",
      titulo: "receber exceção auditada da coordenação",
      cumprido: excecaoConcedida,
    });
  }

  return estadoKit("completo", requisitos, excecaoConcedida ? "excecao" : "regra");
}

function requisitosBaseJovem(fatos: FatosJovemCampanha): RequisitoKitCampanha[] {
  const requisitos: RequisitoKitCampanha[] = [
    {
      chave: "jovem:onboarding",
      titulo: "concluir onboarding",
      cumprido: fatos.onboardingConcluido,
    },
    {
      chave: "jovem:disponibilidade",
      titulo: "preencher disponibilidade",
      cumprido: fatos.disponibilidadePreenchida,
    },
    {
      chave: "jovem:documento_proprio",
      titulo: "assinar o documento próprio",
      cumprido: fatos.termoProprioAssinado,
    },
  ];
  return requisitos;
}

function numerosValidosUnicos(numeros: readonly number[]): Set<number> {
  return new Set(
    numeros.filter((numero) => Number.isInteger(numero) && numero >= 1 && numero <= 24)
  );
}

/** Corte do kit completo do jovem: esperados − 1, com piso 1. O piso evita
 *  meta zero quando só o primeiro encontro oficial venceu; a ausência de
 *  esperados é tratada como inelegibilidade em `calcularProgresso...`, nunca
 *  como conquista automática. */
export function metaKitCompletoJovem(esperados: number): number {
  return Math.max(esperados - 1, 1);
}

/** Encontros oficiais já vencidos na régua agregada da pessoa. Em rematch,
 *  vale a maior contagem entre as duplas DPP: a troca não zera o relógio de
 *  quem continuou no programa, e a união de fatos já não zera os realizados.
 *  Dupla sem `iniciada_em` não contribui porque não há régua confiável para
 *  comparar no SQL e no TypeScript. */
export function esperadosKitCompletoJovem(input: {
  eventos: readonly CicloEvento[];
  duplas: readonly {
    cronograma_id?: string | null;
    iniciada_em?: string | null;
    trilha?: string | null;
  }[];
  agora?: Date;
}): number {
  const agora = input.agora ?? new Date();
  const eventos = [...input.eventos];
  return input.duplas.reduce((maior, dupla) => {
    if (dupla.trilha !== "dpp" || !dupla.iniciada_em) return maior;
    const esperados = encontroEsperado(
      eventosDoCronograma(eventos, dupla.cronograma_id),
      agora,
      dupla.iniciada_em
    );
    return Math.max(maior, esperados);
  }, 0);
}

/** Regra D2 do kit completo do jovem: |R| + min(|A \ R|, 12) >= esperados − 1.
 *  O mesmo número nunca conta duas vezes; se foi regularizado e depois
 *  realizado, permanece apenas em R. */
export function calcularProgressoKitCompletoJovem(
  encontros: ProgressoEncontrosJovemCampanha
): ProgressoKitCompletoJovem {
  const esperados = Number.isInteger(encontros.esperados) && encontros.esperados > 0
    ? encontros.esperados
    : 0;
  const meta = metaKitCompletoJovem(esperados);
  const realizados = numerosValidosUnicos(encontros.numerosRealizados);
  const regularizados = numerosValidosUnicos(encontros.numerosRegularizados);
  for (const numero of realizados) regularizados.delete(numero);

  const regularizadosElegiveis = regularizados.size;
  const regularizadosConsiderados = Math.min(
    regularizadosElegiveis,
    LIMITE_REGULARIZADOS_KIT_COMPLETO_JOVEM
  );
  const totalQuitados = realizados.size + regularizadosConsiderados;
  const elegivel = esperados > 0;
  const completo = elegivel && totalQuitados >= meta;
  const exibidos = Math.min(totalQuitados, meta);

  return {
    realizados: realizados.size,
    regularizadosElegiveis,
    regularizadosConsiderados,
    totalQuitados,
    esperados,
    meta,
    elegivel,
    limiteRegularizados: LIMITE_REGULARIZADOS_KIT_COMPLETO_JOVEM,
    completo,
    texto: elegivel
      ? `${exibidos} de ${meta} ${meta === 1 ? "passo" : "passos"}`
      : "Sem encontros oficiais vencidos ainda",
  };
}

/** Kit padrão do jovem: três passos próprios. Autorização do responsável
 *  fica fora do progresso; quando pendente, é só trava de liberação física. */
export function estadoKitPadraoJovem(fatos: FatosJovemCampanha): EstadoKitCampanha {
  return estadoKit("padrao", requisitosBaseJovem(fatos), "regra");
}

/** Kit completo do jovem: base do kit padrão mais a régua de encontros da dupla. */
export function estadoKitCompletoJovem(
  input: EstadoKitCompletoJovemInput
): EstadoKitCampanha {
  const progresso = calcularProgressoKitCompletoJovem(input.encontros);
  return estadoKit(
    "completo",
    [
      ...requisitosBaseJovem(input.fatos),
      {
        chave: "jovem:encontros_esperados_menos_um",
        titulo: progresso.elegivel
          ? `completar ${progresso.meta} ${progresso.meta === 1 ? "encontro" : "encontros"} da dupla`
          : "acompanhar os encontros da dupla",
        cumprido: progresso.completo,
        detalhe: progresso.texto,
      },
    ],
    "regra"
  );
}
