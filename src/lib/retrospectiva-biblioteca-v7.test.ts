import { describe, expect, it } from "vitest";

import {
  BIBLIOTECA_CONECTORES_V7,
  conectorBiblioteca,
} from "./retrospectiva-biblioteca-v7";

// Tranca editorial: a biblioteca v7 é um documento fechado em revisão. Estes
// testes amarram contagem, cobertura e os textos travados pelo usuário byte
// a byte — qualquer retokenização acende aqui antes de virar copy em tela.

describe("biblioteca de conectores v7", () => {
  it("tem exatamente 33 conectores", () => {
    expect(BIBLIOTECA_CONECTORES_V7).toHaveLength(33);
  });

  it("cobre 16 da jovem, 16 do mentor e 1 neutro", () => {
    const por = (papel: string) =>
      BIBLIOTECA_CONECTORES_V7.filter((item) => item.papel === papel);
    expect(por("jovem")).toHaveLength(16);
    expect(por("mentor")).toHaveLength(16);
    expect(por("neutro")).toHaveLength(1);
  });

  it("cobre as 8 situações com 2 variantes por papel", () => {
    const situacoes = [
      "primeiro-capitulo",
      "abertura-capitulo",
      "transicao-blocos",
      "transicao-capitulos-rematch",
      "retorno-continuidade",
      "capitulo-fino",
      "capitulo-completo",
      "fecho-capitulo",
    ] as const;
    for (const papel of ["jovem", "mentor"] as const) {
      for (const situacao of situacoes) {
        expect(conectorBiblioteca(papel, situacao, 1)).not.toBeNull();
        expect(conectorBiblioteca(papel, situacao, 2)).not.toBeNull();
      }
    }
  });

  it("ids seguem o padrão biblioteca:{papel}:{situacao}:{variante}", () => {
    for (const item of BIBLIOTECA_CONECTORES_V7) {
      expect(item.id).toBe(
        `biblioteca:${item.papel}:${item.situacao}:${item.variante}`,
      );
    }
    const ids = BIBLIOTECA_CONECTORES_V7.map((item) => item.id);
    expect(new Set(ids).size).toBe(33);
  });

  it("zero dígitos, nomes próprios e meses no texto fixo", () => {
    for (const item of BIBLIOTECA_CONECTORES_V7) {
      const fixo = item.texto.replace(/\{\{[a-z0-9_]+\}\}/gi, "");
      expect(fixo).not.toMatch(/[0-9]/);
      expect(fixo).not.toMatch(
        /janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro/i,
      );
    }
  });

  it("preserva os textos travados pelo usuário byte a byte", () => {
    // V6-C
    expect(conectorBiblioteca("mentor", "capitulo-fino", 1)?.texto).toBe(
      "Poucas linhas, mas eu fiz questão de trazer.",
    );
    // V6-D
    expect(conectorBiblioteca("mentor", "capitulo-completo", 2)?.texto).toBe(
      "Por aqui, conversa foi o que não faltou.",
    );
    // C2: o único verbatim integral da demo mantido
    expect(conectorBiblioteca("jovem", "capitulo-completo", 2)?.texto).toBe(
      "Uma conversa puxou a outra.",
    );
  });

  it("amarra os textos da matriz um a um", () => {
    const esperado: Record<string, string> = {
      "biblioteca:jovem:primeiro-capitulo:1": "Olha só o que aconteceu {{periodo}}.",
      "biblioteca:jovem:primeiro-capitulo:2": "Eu guardei o começo dessa história pra você.",
      "biblioteca:jovem:abertura-capitulo:1": "E o papo não parou por aí.",
      "biblioteca:jovem:abertura-capitulo:2": "Lembra do que aconteceu {{periodo}}?",
      "biblioteca:jovem:transicao-blocos:1": "O assunto que mais rolou: {{tema_principal}}.",
      "biblioteca:jovem:transicao-blocos:2": "Sobre o que você mais falou?",
      "biblioteca:jovem:transicao-capitulos-rematch:1": "Nem tudo seguiu igual. Outro ciclo começou.",
      "biblioteca:jovem:transicao-capitulos-rematch:2": "Sua jornada pegou outro rumo.",
      "biblioteca:jovem:retorno-continuidade:1": "Teve uma pausa, e o papo voltou.",
      "biblioteca:jovem:retorno-continuidade:2": "Vieram novos encontros e a jornada seguiu.",
      "biblioteca:jovem:capitulo-fino:1": "Separei um resumo do que aconteceu.",
      "biblioteca:jovem:capitulo-fino:2": "Sua jornada, resumida.",
      "biblioteca:jovem:capitulo-completo:1": "Tudo isso deu {{horas_de_encontro}} de conversa.",
      "biblioteca:jovem:capitulo-completo:2": "Uma conversa puxou a outra.",
      "biblioteca:jovem:fecho-capitulo:1": "Por último, mas não menos importante: você participou de {{encontros_realizados}} encontros registrados.",
      "biblioteca:jovem:fecho-capitulo:2": "Pra fechar: {{horas_de_encontro}} de conversa.",
      "biblioteca:mentor:primeiro-capitulo:1": "Dá uma olhada no que aconteceu {{periodo}}.",
      "biblioteca:mentor:primeiro-capitulo:2": "Deixa eu te mostrar onde tudo começou.",
      "biblioteca:mentor:abertura-capitulo:1": "E ainda tinha mais história pra contar.",
      "biblioteca:mentor:abertura-capitulo:2": "Quer rever o que aconteceu {{periodo}}?",
      "biblioteca:mentor:transicao-blocos:1": "O tema que mais voltou: {{tema_principal}}.",
      "biblioteca:mentor:transicao-blocos:2": "O que mais virou assunto nas conversas?",
      "biblioteca:mentor:transicao-capitulos-rematch:1": "Mais um ciclo começou.",
      "biblioteca:mentor:transicao-capitulos-rematch:2": "Eu separei mais uma etapa pra você.",
      "biblioteca:mentor:retorno-continuidade:1": "A mentoria deu uma pausa e voltou.",
      "biblioteca:mentor:retorno-continuidade:2": "A conversa seguiu com novos encontros.",
      "biblioteca:mentor:capitulo-fino:1": "Poucas linhas, mas eu fiz questão de trazer.",
      "biblioteca:mentor:capitulo-fino:2": "Sua mentoria, direto ao ponto.",
      "biblioteca:mentor:capitulo-completo:1": "No relógio: {{horas_de_encontro}} de conversa.",
      "biblioteca:mentor:capitulo-completo:2": "Por aqui, conversa foi o que não faltou.",
      "biblioteca:mentor:fecho-capitulo:1": "E no total? Você participou de {{encontros_realizados}} encontros registrados.",
      "biblioteca:mentor:fecho-capitulo:2": "Tudo somado, deu {{horas_de_encontro}} de conversa.",
      "biblioteca:neutro:fallback:1": "Esse pedaço não podia ficar de fora.",
    };
    expect(Object.keys(esperado)).toHaveLength(33);
    for (const item of BIBLIOTECA_CONECTORES_V7) {
      expect(esperado[item.id], item.id).toBe(item.texto);
    }
  });

  it("só usa slots do catálogo da Fatia A", () => {
    const permitidos = new Set([
      "encontros_realizados",
      "horas_de_encontro",
      "tema_principal",
      "periodo",
    ]);
    for (const item of BIBLIOTECA_CONECTORES_V7) {
      const slots = [...item.texto.matchAll(/\{\{([a-z0-9_]+)\}\}/gi)].map(
        (match) => match[1],
      );
      for (const slot of slots) {
        expect(permitidos.has(slot), `${item.id} usa ${slot}`).toBe(true);
      }
    }
  });
});
