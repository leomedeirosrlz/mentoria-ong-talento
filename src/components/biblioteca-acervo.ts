import type { Material } from "@/lib/types";

// Regras puras da biblioteca, fora do componente client para o server usar.

/** Para que a pessoa abre o material: decide o ícone e o grupo. */
export type Uso =
  | "roteiro"
  | "mensagem"
  | "instrumento"
  | "cronograma"
  | "guia"
  | "link"
  | "apoio";

export function usoDe(m: Material): Uso {
  const doc = m.path?.startsWith("doc:") ? m.path.slice(4) : "";
  if (doc.startsWith("roteiro-")) return "roteiro";
  if (doc.startsWith("mensagem-")) return "mensagem";
  if (doc.startsWith("instrumento-")) return "instrumento";
  if (doc.startsWith("ciclo-")) return "cronograma";
  if (m.tipo === "guia") return "guia";
  if (m.tipo === "link") return "link";
  return "apoio";
}

export function ordenaMaterial(a: Material, b: Material): number {
  return (
    (a.encontro_num ?? 0) - (b.encontro_num ?? 0) ||
    a.ordem - b.ordem ||
    a.titulo.localeCompare(b.titulo, "pt-BR")
  );
}

/** Os dois grupos fora da faixa de encontros. Sem faixa (especialista), tudo
 *  o que não é mensagem precisa cair em "apoio", com ou sem número. */
export function separarAcervo(materiais: Material[], comFaixa: boolean) {
  const ordenados = [...materiais].sort(ordenaMaterial);
  return {
    mensagens: ordenados.filter((m) => usoDe(m) === "mensagem"),
    apoio: ordenados.filter(
      (m) => usoDe(m) !== "mensagem" && (!comFaixa || m.encontro_num == null)
    ),
  };
}

/** "6", "6º" ou "encontro 6": número do encontro pedido na busca. */
export function numeroBuscado(busca: string): number | null {
  const m = /^\s*(?:encontro\s*)?(\d{1,2})\s*[º°o]?\s*(?:encontro)?\s*$/i.exec(
    busca
  );
  return m ? Number(m[1]) : null;
}
