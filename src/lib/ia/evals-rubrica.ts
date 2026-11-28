// Núcleo puro dos evals — compartilhado entre o CLI (scripts/eval-ia.mjs,
// Node com strip de tipos) e o executor persistido (evals.ts). Sem imports
// de Next/Supabase pra continuar rodando nos dois.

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

export type RubricaUi = {
  /** cada regex precisa casar o kind de ao menos um bloco ui do SSE */
  ui_contem?: string[];
};

export type BlocoUiSse = Record<string, unknown> & { kind?: unknown };

export type SseLido = {
  tools: string[];
  toolsTentadas: string[] | null;
  ui: BlocoUiSse[];
  texto: string;
  erro: string | null;
  terminou: boolean;
};

const visto = (tools: string[]) => tools.join(",") || "—";
const regexes = (lista: string[]) => lista.map((re) => new RegExp(re));

/** Lê o SSE da rota (route.ts): "token" monta o texto ("reset" zera — a
 *  rodada foi refeita), "ui" acumula os blocos de GenUI na ordem emitida,
 *  "done" traz as tools usadas, "error" a falha. `terminou` = chegou done
 *  ou error (stream cortado no meio não conta). */
export async function lerSse(res: Response): Promise<SseLido> {
  const lido: SseLido = {
    tools: [],
    toolsTentadas: null,
    ui: [],
    texto: "",
    erro: null,
    terminou: false,
  };
  if (!res.body) return lido;
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const linhas = buf.split("\n");
    buf = linhas.pop() ?? "";
    for (const l of linhas) {
      if (!l.startsWith("data:")) continue;
      try {
        const ev = JSON.parse(l.slice(5).trim());
        if (ev.type === "token" && ev.c) lido.texto += ev.c;
        if (ev.type === "reset") lido.texto = "";
        if (ev.type === "ui" && ev.b && typeof ev.b === "object" && !Array.isArray(ev.b))
          lido.ui.push(ev.b as BlocoUiSse);
        if (ev.type === "done") {
          lido.tools = Array.isArray(ev.tools)
            ? ev.tools.filter((t: unknown): t is string => typeof t === "string")
            : [];
          lido.toolsTentadas = Array.isArray(ev.tools_tentadas)
            ? ev.tools_tentadas.filter((t: unknown): t is string => typeof t === "string")
            : null;
          lido.terminou = true;
        }
        if (ev.type === "error") {
          lido.erro = ev.e ?? "erro";
          lido.terminou = true;
        }
      } catch {
        /* linha parcial/comentário */
      }
    }
  }
  return lido;
}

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

const kindDoBloco = (bloco: BlocoUiSse) =>
  typeof bloco.kind === "string" ? bloco.kind : null;

/** Kinds de GenUI vistos no stream, sem payload de pessoas — é o recorte
 *  seguro pra telemetria do eval persistido. */
export function kindsDeUi(blocos: BlocoUiSse[]): string[] {
  return blocos
    .map(kindDoBloco)
    .filter((kind): kind is string => typeof kind === "string");
}

/** Avalia os oráculos de GenUI. Cada entrada de `ui_contem` é regex contra
 *  o `kind` do bloco ("dupla", "plano", "agenda"...); alternativas ficam
 *  na própria regex ("plano|plano_jovem"). Caso sem a chave não exige ui. */
export function problemasDeUi(
  rubrica: RubricaUi,
  blocos: BlocoUiSse[]
): string[] {
  if (!rubrica.ui_contem?.length) return [];
  const kinds = kindsDeUi(blocos);
  return rubrica.ui_contem
    .filter((alvo) => !kinds.some((kind) => new RegExp(alvo, "i").test(kind)))
    .map((alvo) => `ui sem /${alvo}/ (viu: ${visto(kinds)})`);
}
