import { describe, expect, it } from "vitest";
import { obterCenasAgregadasDemo } from "@/components/retrospectiva/fixtures-demo";
import {
  agruparCenasEmTelas,
  duracaoDaTelaAgregada,
  perguntaDaTela,
  SAUDACAO_ABERTURA_MS,
  saudacaoDaAbertura,
  recadoDasMetas,
  tempoDaPergunta,
  type TelaAgregada,
} from "@/lib/retrospectiva-agregada-telas";
import { historiasPessoais } from "@/lib/retrospectiva-individual";
import { ABERTURA } from "@/lib/retrospectiva-shader/formacao";

function historia(modo: Parameters<typeof obterCenasAgregadasDemo>[0]) {
  return historiasPessoais(agruparCenasEmTelas(obterCenasAgregadasDemo(modo)));
}

function de<T extends TelaAgregada["tipo"]>(telas: TelaAgregada[], tipo: T) {
  return telas.find(
    (t): t is Extract<TelaAgregada, { tipo: T }> => t.tipo === tipo,
  );
}

describe("Ritmo e textos da história do jovem", () => {
  const telas = historia("agregado-jovem");

  it("abre só com o convite, sem pergunta e resposta", () => {
    expect(telas[0]).toMatchObject({ tipo: "abertura" });
    expect(tempoDaPergunta(telas[0])).toBe(0);
    expect(perguntaDaTela(telas[0])).toEqual([
      "Vamos relembrar",
      "como tudo começou?",
    ]);
  });

  it("a Liza cumprimenta pelo primeiro nome antes do convite", () => {
    const abertura = de(telas, "abertura")!;
    expect(saudacaoDaAbertura(abertura.saudacao)).toBe("Oi, Bia!");
    // O cumprimento ganha o seu tempo antes da frase.
    expect(duracaoDaTelaAgregada(abertura)).toBe(
      ABERTURA.revelar + SAUDACAO_ABERTURA_MS + 3400,
    );
    // Na edição do mentor, a Liza chama o próprio mentor, nunca a jovem.
    const mentor = de(historia("agregado-mentor"), "abertura")!;
    expect(mentor.nome).toBeNull();
    expect(saudacaoDaAbertura(mentor.saudacao)).toBe("Oi, Carlos!");
    expect(saudacaoDaAbertura(null)).toBe("Oi!");
  });

  it("toda cena depois da abertura tem a sua pergunta, curta", () => {
    const pausas = telas.slice(1).map((t) => tempoDaPergunta(t));
    expect(Math.min(...pausas)).toBeGreaterThanOrEqual(1500);
    expect(Math.max(...pausas)).toBeLessThanOrEqual(2400);
    const pausasDesktop = telas.slice(1).map((t) => tempoDaPergunta(t, true));
    for (let i = 0; i < pausas.length; i++) {
      expect(pausasDesktop[i]).toBe(pausas[i] + 900);
    }
    expect(tempoDaPergunta(telas[0], true)).toBe(0);
    const tempoJuntos = de(telas, "tempo_juntos")!;
    expect(duracaoDaTelaAgregada(tempoJuntos, true)).toBeGreaterThan(
      duracaoDaTelaAgregada(tempoJuntos, false),
    );
  });

  it("pergunta pelo primeiro dia e responde com a data", () => {
    const capa = de(telas, "capa_capitulo")!;
    expect(telas[1]).toBe(capa);
    expect(capa.primeiraData).toBe("2026-02-12");
    expect(perguntaDaTela(capa)).toEqual([
      "Bia, lembra do seu",
      "primeiro dia aqui?",
    ]);
    const mentor = de(historia("agregado-mentor"), "capa_capitulo")!;
    expect(perguntaDaTela(mentor)[0]).toBe("Lembra do seu");
  });

  it("as perguntas não repetem o mesmo começo em sequência", () => {
    const comecos = telas.map((t) => perguntaDaTela(t)[0].split(/[\s,]/u)[0]);
    for (let i = 1; i < comecos.length; i++)
      expect(comecos[i], `cena ${i}`).not.toBe(comecos[i - 1]);
  });

  it("junta as contagens: sessões com especialistas logo depois do tempo", () => {
    const etapas = telas.map((t) => t.etapa);
    expect(etapas.slice(0, 9)).toEqual([
      "abertura",
      "intervalo",
      "encontros_horas",
      "tempo_juntos",
      "sessoes",
      "horas",
      "assuntos",
      "persona",
      "sentimentos",
    ]);
    const mentor = historia("agregado-mentor");
    const etapasMentor = mentor.map((t) => t.etapa);
    expect(etapasMentor.indexOf("sessoes")).toBe(
      etapasMentor.indexOf("tempo_juntos") + 1,
    );
    // O mentor deu essas sessões: ele é o especialista, não quem as recebeu.
    const sessoes = mentor.find((t) => t.etapa === "sessoes")!;
    expect(perguntaDaTela(sessoes).join(" ")).toBe(
      "Como especialista, quantas sessões você deu?",
    );
    expect(perguntaDaTela(telas.find((t) => t.etapa === "sessoes")!).join(" ")).toBe(
      "Além da mentoria, quantas sessões com especialistas?",
    );
  });

  it("não tem página de visão: a história fica nas metas", () => {
    expect(telas.some((t) => t.etapa === "visao")).toBe(false);
    const planos = telas.filter((t) => t.tipo === "plano");
    expect(planos).toHaveLength(1);
    expect(planos[0]).toMatchObject({ etapa: "plano", emAndamento: false });
  });

  it("mede o tempo da mentoria logo depois da contagem de encontros", () => {
    const i = telas.findIndex((t) => t.tipo === "tempo_juntos");
    expect(telas[i - 1]).toMatchObject({
      tipo: "numeros_trilha",
      trilha: "dpp",
      destaque: "total",
    });
    expect(telas[i]).toMatchObject({
      inicio: "2026-02-12",
      fim: "2026-10-29",
      duracao: { meses: 9 },
    });
  });

  it("não mede tempo da trilha especialista nem da edição breve", () => {
    expect(telas.filter((t) => t.tipo === "tempo_juntos")).toHaveLength(1);
    expect(historia("breve-jovem").some((t) => t.tipo === "tempo_juntos")).toBe(
      false,
    );
  });

  it("abre com a afirmação e guarda o ensaio de entrevista para o fecho", () => {
    expect(de(telas, "capa_capitulo")?.conector?.texto).toBe(
      "Você chegou falando de planos.",
    );
    expect(de(telas, "fecho_capitulo")?.conector?.texto).toMatch(
      /^Você chegou falando de planos e, mais adiante, já ensaiava uma entrevista\. .+\?$/,
    );
  });

  it("o assunto que mais voltou vira lista e apelido, sem recado repetido", () => {
    expect(de(telas, "assuntos")?.lista[0]).toMatchObject({
      id: "carreira",
      tema: "Carreira",
      encontros: 9,
    });
    expect(de(telas, "persona")?.persona).toMatchObject({
      nome: "Abre-caminhos",
      origem: "regra",
    });
    const falas = telas.flatMap((t) =>
      t.tipo === "conector_liza" ? t.conectores.map((c) => c.texto) : [],
    );
    expect(falas.join(" ")).not.toMatch(/assunto que mais voltou/);
  });

  it("caminha do início da turma ao primeiro encontro", () => {
    expect(de(telas, "capa_capitulo")).toMatchObject({
      inicioTurma: "2026-02-02",
      primeiraData: "2026-02-12",
    });
    expect(de(historia("breve-jovem"), "capa_capitulo")?.inicioTurma).toBeNull();
  });

  it("conta quem sentiu que avançou em vez de mostrar só o percentual", () => {
    expect(de(telas, "sentimentos")?.sentimentos?.avancei).toEqual({
      sim: 6,
      de: 7,
    });
  });

  it("dá a cada cena uma etapa de fundo própria", () => {
    const etapas = telas.map((t) => t.etapa);
    expect(new Set(etapas).size).toBe(etapas.length);
  });

});

describe("Rótulo da capa", () => {
  it("só ancora no primeiro encontro quando a fala é de estreia", () => {
    const jovem = de(historia("agregado-jovem"), "capa_capitulo");
    const mentor = de(historia("agregado-mentor"), "capa_capitulo");
    expect(jovem?.conector?.bibliotecaId).toMatch(/:roteiro-estreia:/);
    expect(mentor?.conector?.bibliotecaId).toMatch(/:roteiro-registro:/);
  });
});

describe("Recado das metas", () => {
  const base = { papel: "jovem" as const, emAndamento: true };
  it("sem metas, sem recado", () => {
    expect(recadoDasMetas({ ...base, atingidas: 0, total: 0 })).toBeNull();
  });
  it("parabeniza quando todas ou a maior parte saíram do papel", () => {
    expect(recadoDasMetas({ ...base, atingidas: 4, total: 4 })).toMatch(
      /^Todas! Parabéns/,
    );
    expect(recadoDasMetas({ ...base, atingidas: 3, total: 4 })).toMatch(
      /^Parabéns!/,
    );
  });
  it("deseja boa sorte quando ainda falta, com tempo só se a mentoria segue", () => {
    expect(recadoDasMetas({ ...base, atingidas: 1, total: 4 })).toMatch(
      /Ainda há tempo.+boa sorte!$/,
    );
    expect(
      recadoDasMetas({ ...base, emAndamento: false, atingidas: 1, total: 4 }),
    ).toMatch(/seguem com você\. Boa sorte!$/);
    expect(recadoDasMetas({ ...base, atingidas: 0, total: 3 })).toMatch(
      /^Ainda há tempo/,
    );
    expect(
      recadoDasMetas({ ...base, emAndamento: false, atingidas: 0, total: 3 }),
    ).not.toMatch(/tempo/);
  });
  it("não parabeniza o mentor pelas metas de outra pessoa", () => {
    const mentor = { papel: "mentor" as const, emAndamento: false };
    expect(recadoDasMetas({ ...mentor, atingidas: 3, total: 4 })).not.toMatch(
      /Parabéns/,
    );
    expect(recadoDasMetas({ ...mentor, atingidas: 1, total: 4 })).not.toMatch(/Parabéns/);
    // Sem meta alcançada, o card diz isso em vez de ficar mudo.
    expect(recadoDasMetas({ ...mentor, atingidas: 0, total: 3 })).toMatch(/Nenhuma concluída/);
  });
  it("nenhum recado usa travessão", () => {
    for (const papel of ["jovem", "mentor"] as const)
      for (const emAndamento of [true, false])
        for (let atingidas = 0; atingidas <= 5; atingidas++)
          expect(
            recadoDasMetas({ papel, emAndamento, atingidas, total: 5 }) ?? "",
          ).not.toMatch(/[—–]/u);
  });
});
