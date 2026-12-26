import { chaveDoSelo } from "@/lib/selos-perfil";
import type {
  Conquista,
  ConquistaFutura,
  ConquistaGlifo,
  NivelJornada,
  NiveisJornada,
  RaridadeConquista,
} from "@/lib/conquistas";

// O que é "novo" para este aparelho e como cada peça é comemorada. Puro: a
// regra de conquista continua em lib/conquistas; aqui só se compara o que ela
// devolve com o conjunto de chaves que a pessoa já viu.

/** De qual leitura a peça depende. A primeira vez que uma fonte aparece entra
 *  em silêncio: a página de materiais lê menos que o perfil, e a RPC da
 *  jornada pode falhar numa visita e voltar na outra. */
export type Fonte =
  | "encontros"
  | "jornada"
  | "avaliacoes"
  | "combinados"
  | "pdm"
  | "perfil"
  | "assinaturas";

export type Festa = {
  chave: string;
  /** chaves que esta festa também dá por vistas: degraus de baixo e a peça
   *  gêmea do mesmo momento */
  tambem: string[];
  fonte: Fonte;
  forca: RaridadeConquista;
  /** "Subiu de nível", "Conquista nova" */
  chamada: string;
  titulo: string;
  frase: string;
  glifo: ConquistaGlifo;
  tom: { cor: string; tinta: string };
  /** null = não pode ir para os selos do perfil */
  chaveSelo: string | null;
  barra: { id: string; rotulo: string; atual: number; alvo: number } | null;
};

export type Memoria = {
  fontes: Fonte[];
  vistas: string[];
  /** último valor visto de cada barra, para ela avançar do antigo ao novo */
  progresso: Record<string, number>;
};

const PESO: Record<RaridadeConquista, number> = {
  inicial: 0,
  constancia: 1,
  marco_grande: 2,
  lendaria: 3,
};

const FORCA_FIXA: Record<string, RaridadeConquista> = {
  "marco:primeiro": "constancia",
  "marco:metade": "marco_grande",
  "marco:reta_final": "marco_grande",
  "marco:completo": "lendaria",
  "inst:pdm": "constancia",
  "inst:avaliacao_360": "marco_grande",
};

function fonteDaChave(chave: string): Fonte {
  if (chave.startsWith("inst:")) return "jornada";
  if (chave.startsWith("conta:avaliacoes")) return "avaliacoes";
  if (chave.startsWith("conta:combinados")) return "combinados";
  if (chave.startsWith("pdm:")) return "pdm";
  if (chave.startsWith("perfil:")) return "perfil";
  if (chave.startsWith("doc:")) return "assinaturas";
  return "encontros";
}

export function festaDaConquista(c: Conquista): Festa {
  const abaixo = c.familia
    ? Array.from({ length: (c.tier ?? 1) - 1 }, (_, i) =>
        c.chave.replace(/-\d+$/, `-${i + 1}`)
      )
    : [];
  return {
    chave: c.chave,
    tambem: abaixo,
    fonte: fonteDaChave(c.chave),
    forca: c.raridade ?? FORCA_FIXA[c.chave] ?? "inicial",
    chamada: "Conquista nova",
    titulo: c.titulo,
    frase: c.detalhe,
    glifo: c.glifo,
    tom: c.tom,
    chaveSelo: chaveDoSelo(c),
    barra:
      c.familia && c.proximo?.progresso
        ? {
            id: c.familia,
            rotulo: `Próximo: ${c.proximo.titulo}`,
            ...c.proximo.progresso,
          }
        : null,
  };
}

export function festaDaFaixa(f: NivelJornada, nivel: NiveisJornada): Festa {
  const prox = nivel.faixas.find((x) => x.chave === nivel.proximo?.chave);
  return {
    chave: `nivel:${f.chave}`,
    tambem: [],
    fonte: "encontros",
    forca: f.chave === "inicio" ? "constancia" : "lendaria",
    chamada: f.chave === "inicio" ? "Seu primeiro nível" : "Subiu de nível",
    titulo: f.titulo,
    frase: f.detalhe,
    glifo: f.glifo,
    tom: f.tom,
    chaveSelo: `nivel:${f.chave}`,
    barra:
      f.chave === nivel.atual && nivel.proximo && prox
        ? {
            id: "nivel",
            rotulo: `Até ${prox.titulo}: ${nivel.sessao ? "sessões" : "encontros"}`,
            ...nivel.proximo.encontros,
          }
        : null,
  };
}

/** Tudo o que já é da pessoa, do mais raro ao mais comum (empate: o mais
 *  alto da régua de nível e depois o mais recente). */
export function festasDoJovem(
  conquistas: Conquista[],
  nivel: NiveisJornada | null
): Festa[] {
  const faixas = (nivel?.faixas ?? [])
    .filter((f) => f.estado === "ganho")
    .reverse()
    .map((f) => festaDaFaixa(f, nivel!));
  const estante = [...conquistas].reverse().map(festaDaConquista);
  return [...faixas, ...estante].sort((a, b) => PESO[b.forca] - PESO[a.forca]);
}

const chavesDe = (f: Festa) => [f.chave, ...f.tambem];
const unir = <T>(a: T[], b: T[]) => [...new Set([...a, ...b])];

function progressoDe(festas: Festa[]): Record<string, number> {
  return Object.fromEntries(
    festas.flatMap((f) => (f.barra ? [[f.barra.id, f.barra.atual]] : []))
  );
}

// o mesmo momento tem duas peças: uma festa só
const GEMEAS: [fica: string, some: string][] = [
  ["marco:primeiro", "nivel:inicio"],
  ["nivel:completa", "marco:completo"],
];

function juntarGemeas(novas: Festa[]): Festa[] {
  let lista = novas;
  for (const [fica, some] of GEMEAS) {
    const outra = lista.find((f) => f.chave === some);
    if (!outra || !lista.some((f) => f.chave === fica)) continue;
    lista = lista
      .filter((f) => f !== outra)
      .map((f) =>
        f.chave === fica ? { ...f, tambem: [...f.tambem, ...chavesDe(outra)] } : f
      );
  }
  return lista;
}

/** Compara o que a pessoa tem com o que o aparelho já viu. Devolve as novas
 *  e a memória a gravar agora (sem as novas: elas só contam como vistas
 *  quando abertas). Primeira visita: tudo entra em silêncio. O conjunto só
 *  cresce, então correção que tira e devolve não comemora de novo. */
export function conferir(
  antes: Memoria | null,
  festas: Festa[],
  fontes: Fonte[],
  porVir: Record<string, number> = {}
): { novas: Festa[]; memoria: Memoria } {
  if (!antes)
    return {
      novas: [],
      memoria: {
        fontes,
        vistas: unir([], festas.flatMap(chavesDe)),
        progresso: { ...porVir, ...progressoDe(festas) },
      },
    };
  const silenciosas = festas.filter((f) => !antes.fontes.includes(f.fonte));
  const vistas = unir(antes.vistas, silenciosas.flatMap(chavesDe));
  const jaViu = new Set(vistas);
  const novas = juntarGemeas(festas.filter((f) => !jaViu.has(f.chave))).map(
    (f) => comAntigo(f, antes.progresso)
  );
  return {
    novas,
    memoria: {
      fontes: unir(antes.fontes, fontes),
      vistas,
      // com novidade pendente, o valor antigo fica para a barra animar
      progresso: novas.length
        ? antes.progresso
        : { ...antes.progresso, ...porVir, ...progressoDe(festas) },
    },
  };
}

/** O quanto já andou a família que ainda não tem degrau ganho. */
export function progressoPorVir(
  futuras: ConquistaFutura[]
): Record<string, number> {
  return Object.fromEntries(
    futuras.flatMap((f) =>
      f.familia && f.progresso ? [[f.familia, f.progresso.atual]] : []
    )
  );
}

export type FestaNova = Festa & { barraDe?: number };

function comAntigo(f: Festa, progresso: Record<string, number>): FestaNova {
  const de = f.barra ? progresso[f.barra.id] : undefined;
  return de != null && de < f.barra!.atual ? { ...f, barraDe: de } : f;
}

export function marcarVistas(memoria: Memoria, abertas: Festa[]): Memoria {
  return {
    ...memoria,
    vistas: unir(memoria.vistas, abertas.flatMap(chavesDe)),
    progresso: { ...memoria.progresso, ...progressoDe(abertas) },
  };
}

export function lerMemoria(raw: string | null): Memoria | null {
  if (!raw) return null;
  try {
    const m = JSON.parse(raw) as Partial<Memoria>;
    if (!Array.isArray(m.vistas) || !Array.isArray(m.fontes)) return null;
    return {
      vistas: m.vistas,
      fontes: m.fontes,
      progresso: m.progresso ?? {},
    };
  } catch {
    return null;
  }
}

/** Na demonstração nada persiste entre visitantes: uma peça fixa chega como
 *  nova. O nível é a festa maior, então é ela que a vitrine mostra. */
export function festaDaDemo(festas: Festa[]): FestaNova[] {
  const f =
    festas.find((x) => x.chave === "nivel:constancia") ?? festas[0] ?? null;
  if (!f) return [];
  return [f.barra ? { ...f, barraDe: Math.max(0, f.barra.atual - 1) } : f];
}

/** "11 de 23": família já ganha conta uma vez, mesmo com degrau por vir. */
export function placarDaEstante(
  conquistas: Conquista[],
  futuras: ConquistaFutura[]
) {
  const familias = new Set(conquistas.map((c) => c.familia).filter(Boolean));
  const faltam = futuras.filter((f) => !f.familia || !familias.has(f.familia));
  return { ganhas: conquistas.length, total: conquistas.length + faltam.length };
}

/** A próxima a destacar: o marco da régua; sem ele, a que está mais perto. */
export function proximaConquista(
  futuras: ConquistaFutura[]
): ConquistaFutura | null {
  const perto = (f: ConquistaFutura) =>
    f.progresso ? f.progresso.atual / Math.max(1, f.progresso.alvo) : -1;
  return (
    futuras.find((f) => f.proximo) ??
    [...futuras].sort((a, b) => perto(b) - perto(a))[0] ??
    null
  );
}
