// Scorer determinístico do piloto de UX (sem LLM no caminho): recebe as
// 7 dimensões já medidas (0-100 cada, ou null quando não houve evidência)
// e devolve a média ponderada. Dimensão sem evidência é null, nunca 0:
// zero é uma medição ruim, null é "não medimos" — e média incompleta não
// pontua nem aprova. Violação crítica de acessibilidade bloqueia sozinha,
// independente da média.

export const PESOS_UX = {
  hierarquia: 20,
  usabilidade: 20,
  carga: 15,
  a11y: 20,
  consistencia: 10,
  responsividade: 10,
  feedback: 5,
} as const;

export type DimensaoUx = keyof typeof PESOS_UX;
export type DimensoesUx = Record<DimensaoUx, number | null>;

export type VereditoPontuacao = "pontuado" | "sem-evidencia" | "bloqueado";

export interface ResultadoPontuacao {
  dimensoes: DimensoesUx;
  /** Média ponderada (2 casas) ou null quando qualquer dimensão está
   *  sem evidência. */
  media: number | null;
  /** Dimensões null, na ordem dos pesos. */
  faltantes: DimensaoUx[];
  /** true quando há violação crítica de a11y: reprova o ciclo inteiro
   *  mesmo com média alta. */
  bloqueadoCriticoA11y: boolean;
  veredito: VereditoPontuacao;
}

function validarDimensao(nome: string, valor: number | null | undefined) {
  if (valor == null) return null;
  if (!Number.isFinite(valor) || valor < 0 || valor > 100) {
    throw new RangeError(`Dimensão ${nome} fora de 0-100: ${valor}`);
  }
  return valor;
}

/**
 * Pontua as dimensões medidas. `violacoesCriticasA11y` é a contagem de
 * violações axe critical da rodada (do runner): > 0 bloqueia o veredito
 * sem olhar a média.
 */
export function pontuarUx(
  dimensoes: Partial<DimensoesUx>,
  opts?: { violacoesCriticasA11y?: number }
): ResultadoPontuacao {
  const normalizadas = {} as DimensoesUx;
  for (const nome of Object.keys(PESOS_UX) as DimensaoUx[]) {
    normalizadas[nome] = validarDimensao(nome, dimensoes[nome]);
  }
  const faltantes = (Object.keys(PESOS_UX) as DimensaoUx[]).filter(
    (nome) => normalizadas[nome] == null
  );
  const bloqueadoCriticoA11y = (opts?.violacoesCriticasA11y ?? 0) > 0;
  const mediaBruta =
    faltantes.length === 0
      ? (Object.keys(PESOS_UX) as DimensaoUx[]).reduce(
          (soma, nome) => soma + normalizadas[nome]! * PESOS_UX[nome],
          0
        ) / 100
      : null;
  // arredonda pra 2 casas: 70.15 do exemplo não pode virar 70.149999…
  const mediaFinal =
    mediaBruta == null ? null : Math.round(mediaBruta * 100) / 100;
  return {
    dimensoes: normalizadas,
    media: mediaFinal,
    faltantes,
    bloqueadoCriticoA11y,
    veredito: bloqueadoCriticoA11y
      ? "bloqueado"
      : mediaFinal == null
        ? "sem-evidencia"
        : "pontuado",
  };
}

export interface FatoresPrioridade {
  /** Severidade do problema. */
  s: number;
  /** Frequência (quantas telas/pessoas esbarram). */
  f: number;
  /** Impacto na tarefa do usuário. */
  i: number;
  /** Confiança na evidência. */
  c: number;
  /** Esforço estimado da correção (> 0). */
  e: number;
}

/** Prioridade P = S × F × I × C / E — pura, pra ordenar o backlog do
 *  piloto sem discussão de gosto. Esforço zero não existe (divisão). */
export function prioridade({ s, f, i, c, e }: FatoresPrioridade): number {
  const fatores = { s, f, i, c, e };
  for (const [nome, valor] of Object.entries(fatores)) {
    if (!Number.isFinite(valor) || valor < 0) {
      throw new RangeError(`Fator ${nome} inválido: ${valor}`);
    }
  }
  if (e === 0) throw new RangeError("Esforço (e) não pode ser 0.");
  return (s * f * i * c) / e;
}
