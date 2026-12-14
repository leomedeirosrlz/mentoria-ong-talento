// Diff baseline × depois do piloto de UX: compara dois resultados do
// runner (mesma rota, mesma matriz) e emite o veredito de parada do
// ciclo — qualquer regressão objetiva OU nenhuma melhoria objetiva =
// parar. Célula que existe num lado só não é melhora nem piora: é
// "sem dado" (matriz diferente entre rodadas não se compara às cegas).
// A contagem de CTAs preenchidos acima da dobra é só contexto (mais
// CTA não é bom nem ruim por si), por isso não entra no veredito.

export interface CelulaMatrizUx {
  viewport: number;
  pointer: string;
  theme: string;
  estado: string;
  ovX: number;
  axeCriticalSerious: number;
  smallTouchTargets: number;
  filledCtasAboveFold: number;
  consoleErrors: number;
  screenshot: string;
}

/** Saída do runner (scripts/ux-audit/runner.mjs) — o schema do JSON. */
export interface AuditoriaUxResultado {
  commit: string;
  rota: string;
  matriz: CelulaMatrizUx[];
  findings: unknown[];
}

export type ClasseMetrica = "melhoria" | "regressao" | "igual" | "sem-dado";

export interface MetricaComparada {
  metrica: string;
  antes: number | null;
  depois: number | null;
  delta: number | null;
  classe: ClasseMetrica;
}

export interface CelulaComparada {
  chave: string;
  metricas: MetricaComparada[];
}

export type VereditoDiff = "continuar" | "parar";

export interface ResultadoDiffUx {
  celulas: CelulaComparada[];
  totais: {
    melhorias: number;
    regressoes: number;
    iguais: number;
    /** Métricas sem par (célula ausente num dos lados). */
    semDado: number;
    celulasSoNumLado: number;
  };
  /** Achados novos/sumidos contam como contexto no relatório, não no
   *  veredito (o veredito é das métricas objetivas da matriz). */
  findings: { antes: number; depois: number };
  veredito: VereditoDiff;
  motivos: string[];
}

// Menor é melhor em todas as métricas objetivas do runner.
const METRICAS_OBJETIVAS = [
  "ovX",
  "axeCriticalSerious",
  "smallTouchTargets",
  "consoleErrors",
] as const;

export function chaveCelula(c: Pick<CelulaMatrizUx, "viewport" | "pointer" | "theme" | "estado">): string {
  return `${c.viewport}|${c.pointer}|${c.theme}|${c.estado}`;
}

export function compararAuditorias(
  antes: AuditoriaUxResultado,
  depois: AuditoriaUxResultado
): ResultadoDiffUx {
  const mapaAntes = new Map(antes.matriz.map((c) => [chaveCelula(c), c]));
  const mapaDepois = new Map(depois.matriz.map((c) => [chaveCelula(c), c]));
  const chaves = [...new Set([...mapaAntes.keys(), ...mapaDepois.keys()])].sort();

  const totais = {
    melhorias: 0,
    regressoes: 0,
    iguais: 0,
    semDado: 0,
    celulasSoNumLado: 0,
  };
  const celulas: CelulaComparada[] = [];

  for (const chave of chaves) {
    const a = mapaAntes.get(chave);
    const d = mapaDepois.get(chave);
    if (!a || !d) totais.celulasSoNumLado++;
    const metricas: MetricaComparada[] = METRICAS_OBJETIVAS.map((metrica) => {
      const valorAntes = a ? a[metrica] : null;
      const valorDepois = d ? d[metrica] : null;
      if (valorAntes == null || valorDepois == null) {
        totais.semDado++;
        return { metrica, antes: valorAntes, depois: valorDepois, delta: null, classe: "sem-dado" as const };
      }
      const delta = valorDepois - valorAntes;
      const classe: ClasseMetrica =
        delta < 0 ? "melhoria" : delta > 0 ? "regressao" : "igual";
      if (classe === "melhoria") totais.melhorias++;
      else if (classe === "regressao") totais.regressoes++;
      else totais.iguais++;
      return { metrica, antes: valorAntes, depois: valorDepois, delta, classe };
    });
    celulas.push({ chave, metricas });
  }

  const motivos: string[] = [];
  if (totais.regressoes > 0) {
    motivos.push(`${totais.regressoes} métrica(s) regrediram — parar e investigar antes de seguir.`);
  }
  if (totais.melhorias === 0) {
    motivos.push("Nenhuma melhoria objetiva na matriz comparada — parar (não seguir por insistência).");
  }
  const parar = motivos.length > 0;
  return {
    celulas,
    totais,
    findings: { antes: antes.findings.length, depois: depois.findings.length },
    veredito: parar ? "parar" : "continuar",
    motivos: parar ? motivos : ["Sem regressões e com melhoria objetiva — ciclo pode continuar."],
  };
}
