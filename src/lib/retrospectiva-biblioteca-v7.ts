// Biblioteca de conectores v7: os 33 textos exatos, fechados na revisão
// delegada (Shared/biblioteca-conectores-v7.md, sha 94084f7b...). A fonte
// editorial é o documento; este módulo é a cópia canônica em código, byte a
// byte — nenhuma retokenização, plural ou pontuação mexidos aqui. Qualquer
// diferença de texto é bloqueio a reportar, nunca correção silenciosa.
//
// Slots vêm no formato da biblioteca ({{slot}}); a interpolação converte
// para o formato da engine ({slot}) na hora de resolver.

export type RetroPapelConector = "jovem" | "mentor";

export type RetroSituacaoConector =
  | "primeiro-capitulo"
  | "abertura-capitulo"
  | "transicao-blocos"
  | "transicao-capitulos-rematch"
  | "retorno-continuidade"
  | "capitulo-fino"
  | "capitulo-completo"
  | "fecho-capitulo"
  | "fallback";

export type RetroConectorBiblioteca = {
  id: string;
  papel: RetroPapelConector | "neutro";
  situacao: RetroSituacaoConector;
  variante: 1 | 2;
  texto: string;
};

function conector(
  papel: RetroPapelConector | "neutro",
  situacao: RetroSituacaoConector,
  variante: 1 | 2,
  texto: string,
): RetroConectorBiblioteca {
  return {
    id: `biblioteca:${papel}:${situacao}:${variante}`,
    papel,
    situacao,
    variante,
    texto,
  };
}

export const BIBLIOTECA_CONECTORES_V7: readonly RetroConectorBiblioteca[] = [
  // jovem — primeiro capítulo
  conector("jovem", "primeiro-capitulo", 1, "Olha só o que aconteceu {{periodo}}."),
  conector("jovem", "primeiro-capitulo", 2, "Eu guardei o começo dessa história pra você."),
  // jovem — abertura de capítulo
  conector("jovem", "abertura-capitulo", 1, "E o papo não parou por aí."),
  conector("jovem", "abertura-capitulo", 2, "Lembra do que aconteceu {{periodo}}?"),
  // jovem — transição entre blocos
  conector("jovem", "transicao-blocos", 1, "O assunto que mais rolou: {{tema_principal}}."),
  conector("jovem", "transicao-blocos", 2, "Sobre o que você mais falou?"),
  // jovem — transição entre capítulos ou rematch
  conector("jovem", "transicao-capitulos-rematch", 1, "Nem tudo seguiu igual. Outro ciclo começou."),
  conector("jovem", "transicao-capitulos-rematch", 2, "Sua jornada pegou outro rumo."),
  // jovem — retorno ou continuidade
  conector("jovem", "retorno-continuidade", 1, "Teve uma pausa, e o papo voltou."),
  conector("jovem", "retorno-continuidade", 2, "Vieram novos encontros e a jornada seguiu."),
  // jovem — capítulo fino
  conector("jovem", "capitulo-fino", 1, "Separei um resumo do que aconteceu."),
  conector("jovem", "capitulo-fino", 2, "Sua jornada, resumida."),
  // jovem — capítulo completo
  conector("jovem", "capitulo-completo", 1, "Tudo isso deu {{horas_de_encontro}} de conversa."),
  conector("jovem", "capitulo-completo", 2, "Uma conversa puxou a outra."),
  // jovem — fecho de capítulo
  conector("jovem", "fecho-capitulo", 1, "Por último, mas não menos importante: você participou de {{encontros_realizados}} encontros registrados."),
  conector("jovem", "fecho-capitulo", 2, "Pra fechar: {{horas_de_encontro}} de conversa."),
  // mentor — primeiro capítulo
  conector("mentor", "primeiro-capitulo", 1, "Dá uma olhada no que aconteceu {{periodo}}."),
  conector("mentor", "primeiro-capitulo", 2, "Deixa eu te mostrar onde tudo começou."),
  // mentor — abertura de capítulo
  conector("mentor", "abertura-capitulo", 1, "E ainda tinha mais história pra contar."),
  conector("mentor", "abertura-capitulo", 2, "Quer rever o que aconteceu {{periodo}}?"),
  // mentor — transição entre blocos
  conector("mentor", "transicao-blocos", 1, "O tema que mais voltou: {{tema_principal}}."),
  conector("mentor", "transicao-blocos", 2, "O que mais virou assunto nas conversas?"),
  // mentor — transição entre capítulos ou rematch
  conector("mentor", "transicao-capitulos-rematch", 1, "Mais um ciclo começou."),
  conector("mentor", "transicao-capitulos-rematch", 2, "Eu separei mais uma etapa pra você."),
  // mentor — retorno ou continuidade
  conector("mentor", "retorno-continuidade", 1, "A mentoria deu uma pausa e voltou."),
  conector("mentor", "retorno-continuidade", 2, "A conversa seguiu com novos encontros."),
  // mentor — capítulo fino
  conector("mentor", "capitulo-fino", 1, "Poucas linhas, mas eu fiz questão de trazer."),
  conector("mentor", "capitulo-fino", 2, "Sua mentoria, direto ao ponto."),
  // mentor — capítulo completo
  conector("mentor", "capitulo-completo", 1, "No relógio: {{horas_de_encontro}} de conversa."),
  conector("mentor", "capitulo-completo", 2, "Por aqui, conversa foi o que não faltou."),
  // mentor — fecho de capítulo
  conector("mentor", "fecho-capitulo", 1, "E no total? Você participou de {{encontros_realizados}} encontros registrados."),
  conector("mentor", "fecho-capitulo", 2, "Tudo somado, deu {{horas_de_encontro}} de conversa."),
  // fallback neutro universal
  conector("neutro", "fallback", 1, "Esse pedaço não podia ficar de fora."),
];

export function conectorBiblioteca(
  papel: RetroPapelConector,
  situacao: Exclude<RetroSituacaoConector, "fallback">,
  variante: 1 | 2,
): RetroConectorBiblioteca | null {
  return (
    BIBLIOTECA_CONECTORES_V7.find(
      (item) =>
        item.papel === papel &&
        item.situacao === situacao &&
        item.variante === variante,
    ) ?? null
  );
}

export const CONECTOR_FALLBACK_NEUTRO = BIBLIOTECA_CONECTORES_V7.find(
  (item) => item.papel === "neutro",
)!;
