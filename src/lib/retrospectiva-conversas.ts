/** Somente o assunto compartilhado do registro e as marcações da própria jovem. */
type EncontroComTema = { numero: number; tema: string | null };
type AvaliacaoComTemas = { numero: number; temas?: readonly string[] | null };

const CATEGORIAS = [
  {
    id: "carreira",
    tema: "Carreira",
    nome: "Abre-caminhos",
    frase:
      "O assunto que mais voltou nas conversas de vocês foi o mundo do trabalho.",
    marcas: ["carreira"],
    palavras:
      /\b(carreiras?|empregos?|curriculos?|entrevistas?|profiss(?:ao|oes)|profissiona(?:l|is)|portfolios?|estagios?|vagas?|empreendedorismo)\b/,
  },
  {
    id: "pessoal",
    tema: "Desenvolvimento pessoal",
    nome: "Bússola própria",
    frase:
      "Vocês falaram bastante do que é importante pra você e do que quer pra sua vida.",
    marcas: ["pdm", "bem_estar", "hobbies"],
    palavras:
      /\b(autoconhecimento|autoconfianca|confianca|proposito|interesses|rotina|projeto de vida|pdm|bem estar|desenvolvimento pessoal|autoestima)\b/,
  },
  {
    id: "estudos",
    tema: "Estudos",
    nome: "Caça-porquês",
    frase:
      "Vocês conversaram bastante sobre o que aprender e como estudar.",
    marcas: ["estudos"],
    palavras:
      /\b(estud(?:o|os|ar)|escolas?|enem|vestibular|faculdade|cursos?|aprendizagem|universidade)\b/,
  },
  {
    id: "convivencia",
    tema: "Convivência",
    nome: "Faz-ponte",
    frase:
      "Vocês falaram bastante sobre a convivência com as pessoas ao redor.",
    marcas: ["familia", "relacionamentos"],
    palavras:
      /\b(familia|amizades?|relacionamentos?|convivencia|comunicacao|escuta|trabalho em equipe)\b/,
  },
  {
    id: "projetos",
    tema: "Projetos e prática",
    nome: "Mão na massa",
    frase: "Dar forma a uma ideia foi um tema que voltou em vários encontros.",
    marcas: ["dinheiro"],
    palavras:
      /\b(projetos?|orcamentos?|financas?|planejamento financeiro|dinheiro|prototipos?|oficinas?)\b/,
  },
] as const;

const FRASE_PESSOAL = CATEGORIAS.find((c) => c.id === "pessoal")!.frase;

/** A frase do apelido fala com a jovem ("pra você", "sua vida"). Na história
 *  do mentor a vida em questão é a de quem ele acompanhou. Apelido revisado
 *  ou de modelo mantém a frase como veio. */
export function fraseDoApelido(
  persona: { id: string; frase: string },
  papel: "jovem" | "mentor",
): string {
  if (papel === "mentor" && persona.id === "pessoal" && persona.frase === FRASE_PESSOAL)
    return "Vocês falaram bastante sobre o que é importante e sobre os planos de vida de quem você acompanhou.";
  return persona.frase;
}

export type AssuntoRetro = { id: string; tema: string; encontros: number; numeros: number[] };
export type PersonaRetro = { id: string; nome: string; frase: string };
export type ConversasRetro = {
  assuntos: AssuntoRetro[];
  persona: PersonaRetro | null;
};

function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-_]/g, " ");
}

export function conversasDaDupla(
  encontros: readonly EncontroComTema[],
  avaliacoes: readonly AvaliacaoComTemas[] = [],
): ConversasRetro {
  const marcasPorEncontro = new Map<number, Set<string>>();
  for (const { numero, temas } of avaliacoes) {
    const marcas = marcasPorEncontro.get(numero) ?? new Set<string>();
    temas?.forEach((tema) => marcas.add(tema));
    marcasPorEncontro.set(numero, marcas);
  }
  const assuntos = CATEGORIAS.flatMap((categoria) => {
    const vistos = new Set<number>();
    for (const { numero, tema } of encontros) {
      // "Projeto de vida" é a categoria pessoal, não um projeto prático.
      const texto = normalizar(tema ?? "");
      const assunto =
        categoria.id === "projetos"
          ? texto.replace(/projetos? de vida/g, "")
          : texto;
      const marcas = marcasPorEncontro.get(numero);
      if (
        categoria.palavras.test(assunto) ||
        categoria.marcas.some((marca) => marcas?.has(marca))
      )
        vistos.add(numero);
    }
    return vistos.size
      ? [{ id: categoria.id, tema: categoria.tema, encontros: vistos.size, numeros: [...vistos] }]
      : [];
  }).sort((a, b) => b.encontros - a.encontros);
  const primeiro = assuntos[0];
  if (!primeiro || primeiro.encontros < 2) return { assuntos, persona: null };
  if (primeiro.encontros === assuntos[1]?.encontros)
    return {
      assuntos,
      persona: {
        id: "repertorio",
        nome: "Mil assuntos",
        frase:
          "Não deu pra escolher um só: os assuntos ficaram empatados.",
      },
    };
  const categoria = CATEGORIAS.find((c) => c.id === primeiro.id)!;
  return {
    assuntos,
    persona: { id: categoria.id, nome: categoria.nome, frase: categoria.frase },
  };
}

/** Títulos que o cronograma usa para o começo da turma: "Início",
 *  "Início da turma", "Abertura do programa", "Aula inaugural", "Kick-off".
 *  "Início das inscrições" é outro marco e fica de fora. */
const TITULO_DE_ABERTURA =
  /^(?!.*inscri)(?:(?:inicio|abertura)(?: d[aoe]s? .+)?|aula inaugural(?: .+)?|kick ?off(?: .+)?)$/;

/** Marco explícito do cronograma da turma. Uma inscrição ou a criação da dupla são marcos diferentes. */
export function aberturaDaTurma(
  eventos: readonly {
    tipo: string;
    titulo?: string | null;
    data: string | null;
  }[],
) {
  const abertura = eventos
    .filter(
      (e) =>
        e.tipo === "etapa_preparacao" &&
        e.titulo &&
        e.data &&
        TITULO_DE_ABERTURA.test(normalizar(e.titulo).trim().replace(/\s+/g, " ")),
    )
    .map((e) => e.data!)
    .sort((a, b) => a.slice(0, 10).localeCompare(b.slice(0, 10)));
  return abertura[0] ?? null;
}
