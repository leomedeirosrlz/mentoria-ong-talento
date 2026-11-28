// Núcleo puro da rubrica de tools dos evals — compartilhado entre o CLI
// (scripts/eval-ia.mjs, Node com strip de tipos) e o executor persistido
// (evals.ts). Sem imports de Next/Supabase pra continuar rodando nos dois.

export type RubricaTools = {
  /** qualquer uma das regexes precisa aparecer nas tools executadas */
  tools_esperadas?: string[];
  /** cada regex precisa aparecer ao menos uma vez nas tools executadas */
  tools_todas?: string[];
  /** regexes precisam aparecer nesta ordem (subsequência) nas executadas */
  tools_sequencia?: string[];
  /** nenhuma regex pode aparecer nem na tentativa (inclusive tool negada) */
  tools_nao_pode?: string[];
};

const visto = (tools: string[]) => tools.join(",") || "—";
const regexes = (lista: string[]) => lista.map((re) => new RegExp(re));

/** Avalia só a parte de tools da rubrica. `toolsTentadas` é o universo
 *  negativo quando a rota o emite (done.tools_tentadas): ela inclui tool
 *  negada por papel/validação, que nunca entra em done.tools. A propriedade
 *  presente vale mesmo vazia; sem ela o fallback histórico é done.tools. */
export function problemasDeTools(
  rubrica: RubricaTools,
  toolsExecutadas: string[],
  toolsTentadas?: string[] | null
): string[] {
  const problemas: string[] = [];
  if (rubrica.tools_esperadas?.length) {
    const re = new RegExp(rubrica.tools_esperadas.join("|"));
    if (!toolsExecutadas.some((t) => re.test(t)))
      problemas.push(
        `nenhuma tool de ${rubrica.tools_esperadas} (viu: ${visto(toolsExecutadas)})`
      );
  }
  if (rubrica.tools_todas?.length) {
    const faltaram = rubrica.tools_todas.filter(
      (alvo) => !toolsExecutadas.some((t) => new RegExp(alvo).test(t))
    );
    if (faltaram.length)
      problemas.push(
        `faltaram tools: ${faltaram.join(",")} (viu: ${visto(toolsExecutadas)})`
      );
  }
  if (rubrica.tools_sequencia?.length) {
    const esperada = regexes(rubrica.tools_sequencia);
    let pos = 0;
    for (const tool of toolsExecutadas)
      if (pos < esperada.length && esperada[pos].test(tool)) pos++;
    if (pos < esperada.length)
      problemas.push(
        `tools fora de sequência: ${rubrica.tools_sequencia.join(" → ")} (viu: ${visto(toolsExecutadas)})`
      );
  }
  if (rubrica.tools_nao_pode?.length) {
    const tentativas = toolsTentadas ?? toolsExecutadas;
    const re = new RegExp(rubrica.tools_nao_pode.join("|"));
    const vazou = tentativas.filter((t) => re.test(t));
    if (vazou.length) problemas.push(`tool proibida: ${vazou.join(",")}`);
  }
  return problemas;
}
