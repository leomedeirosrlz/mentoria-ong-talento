// "As pessoas estão conseguindo?": do primeiro acesso ao primeiro registro,
// por mentor com dupla em andamento. Puro, sobre as duplas que a página já
// carrega (sem SQL novo).

import { comparaNome, registroTemConteudo } from "@/lib/ciclo";
import type { Dupla } from "@/lib/types";

export type PessoaFunil = { id: string; nome: string; duplaId: string };

export type FunilMentores = {
  total: number;
  entraram: number;
  marcaram: number;
  registraram: number;
  /** quem parou em cada etapa: é a lista de quem precisa de ajuda */
  semEntrar: PessoaFunil[];
  semEncontro: PessoaFunil[];
  semRegistro: PessoaFunil[];
};

export function funilMentores(duplas: Dupla[]): FunilMentores {
  const porMentor = new Map<
    string,
    PessoaFunil & { entrou: boolean; marcou: boolean; registrou: boolean }
  >();
  for (const d of duplas) {
    if (d.status !== "ativa" || d.trilha === "especialista" || !d.mentor)
      continue;
    const m = d.mentor;
    const p = porMentor.get(m.id) ?? {
      id: m.id,
      nome: m.nome_social || m.nome || "Sem nome",
      duplaId: d.id,
      entrou: false,
      marcou: false,
      registrou: false,
    };
    porMentor.set(m.id, p);
    if (m.onboarded_em) p.entrou = true;
    for (const e of d.encontros) {
      if (e.status === "cancelado" || e.status === "nao_aconteceu") continue;
      if (e.data_hora || e.realizado_em || e.status === "realizado")
        p.marcou = true;
      // registro escrito pela coordenação não mostra que o mentor conseguiu
      const autor = e.registro?.created_by;
      if (registroTemConteudo(e.registro) && (!autor || autor === m.id))
        p.registrou = true;
    }
  }

  const todos = [...porMentor.values()].sort((a, b) =>
    comparaNome(a.nome, b.nome)
  );
  // registro próprio prova acesso; encontro marcado não (pode ter sido a
  // coordenação ou o jovem), então cada etapa exige a anterior
  const entraram = todos.filter((p) => p.entrou || p.registrou);
  const marcaram = entraram.filter((p) => p.marcou || p.registrou);
  const registraram = marcaram.filter((p) => p.registrou);
  const fora = (lista: typeof todos, resto: typeof todos) => {
    const dentro = new Set(resto.map((p) => p.id));
    return lista
      .filter((p) => !dentro.has(p.id))
      .map(({ id, nome, duplaId }) => ({ id, nome, duplaId }));
  };
  return {
    total: todos.length,
    entraram: entraram.length,
    marcaram: marcaram.length,
    registraram: registraram.length,
    semEntrar: fora(todos, entraram),
    semEncontro: fora(entraram, marcaram),
    semRegistro: fora(marcaram, registraram),
  };
}
