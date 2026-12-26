// Como o perfil do jovem agrupa as conquistas. Só apresentação: o critério de
// cada peça continua em lib/conquistas.

import type { Conquista, ConquistaFutura } from "@/lib/conquistas";

export const GRUPOS_CONQUISTA = [
  { id: "encontros", nome: "Encontros" },
  { id: "avaliacoes", nome: "Avaliações" },
  { id: "plano", nome: "Plano e metas" },
  { id: "participacao", nome: "Participação" },
] as const;

export type GrupoConquistaId = (typeof GRUPOS_CONQUISTA)[number]["id"];

// por prefixo, na ordem; o que ninguém mapeou cai em Participação
const PREFIXOS: [string, GrupoConquistaId][] = [
  ["marco:", "encontros"],
  ["conta:horas", "encontros"],
  ["conta:presenca", "encontros"],
  ["conta:especialista", "encontros"],
  ["conta:avaliacoes", "avaliacoes"],
  ["inst:roda_", "avaliacoes"],
  ["inst:avaliacao_", "avaliacoes"],
  ["inst:visao", "plano"],
  ["inst:metas", "plano"],
  ["inst:pdm", "plano"],
  ["pdm:", "plano"],
  ["conta:combinados", "plano"],
];

export function grupoDaConquista(chave: string): GrupoConquistaId {
  return PREFIXOS.find(([p]) => chave.startsWith(p))?.[1] ?? "participacao";
}

export type GrupoConquistas = {
  id: GrupoConquistaId;
  nome: string;
  ganhas: Conquista[];
  faltam: ConquistaFutura[];
};

/** Só os grupos com alguma peça. O próximo degrau de uma família já ganha não
 *  vira silhueta: a escada inteira está no detalhe da peça ganha, e o "3 de 6"
 *  precisa bater com o que se vê (mesma conta de placarDaEstante). */
export function agruparConquistas(
  conquistas: Conquista[],
  futuras: ConquistaFutura[]
): GrupoConquistas[] {
  const familias = new Set(conquistas.map((c) => c.familia).filter(Boolean));
  const faltam = futuras.filter((f) => !f.familia || !familias.has(f.familia));
  return GRUPOS_CONQUISTA.map(({ id, nome }) => ({
    id,
    nome,
    ganhas: conquistas.filter((c) => grupoDaConquista(c.chave) === id),
    faltam: faltam.filter((f) => grupoDaConquista(f.chave) === id),
  })).filter((g) => g.ganhas.length + g.faltam.length > 0);
}
