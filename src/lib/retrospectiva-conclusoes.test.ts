import { describe, expect, it } from "vitest";
import {
  conclusaoDaNota,
  conclusaoDasHoras,
  conclusaoDoAvanco,
  conclusaoDoPrimeiroDia,
  conclusaoDosCombinados,
  conclusaoDosEncontros,
  conclusaoDoTempoJuntos,
  detalheDasConversas,
  diasAteOPrimeiroEncontro,
  FRASES_DOS_MARCOS,
} from "./retrospectiva-conclusoes";
import { HORAS_DOS_MARCOS } from "./retrospectiva-stories";

describe("conversas por trás das horas", () => {
  it("só fala quando a sessão combinada faz o número diferir dos encontros", () => {
    expect(detalheDasConversas({ conversas: 10, encontros: 14 })).toBe(
      "Foram 10 conversas: algumas valeram por dois encontros.",
    );
    expect(detalheDasConversas({ conversas: 1, encontros: 2 })).toBe(
      "Foi uma conversa só, que valeu por 2 encontros.",
    );
    expect(detalheDasConversas({ conversas: 14, encontros: 14 })).toBeNull();
    expect(detalheDasConversas({ conversas: null, encontros: 14 })).toBeNull();
    expect(detalheDasConversas({ conversas: 3, encontros: 5, sessao: true })).toMatch(/^Foram 3 sessões/);
  });

  it("primeira conversa antes da turma abrir", () => {
    expect(
      conclusaoDoPrimeiroDia({ inicioTurma: "2026-02-10", primeiraData: "2026-02-03" }),
    ).toMatch(/antes mesmo da turma/);
  });
});

describe("conclusões dos stories", () => {
  it("o segundo card mede a distância entre o início da turma e a primeira conversa", () => {
    expect(diasAteOPrimeiroEncontro("2026-02-02", "2026-02-03T19:00:00-03:00")).toBe(1);
    expect(diasAteOPrimeiroEncontro("2026-02-10", "2026-02-03")).toBeNull();
    expect(conclusaoDoPrimeiroDia({ inicioTurma: "2026-02-02", primeiraData: "2026-02-02" })).toMatch(
      /mesmo dia/,
    );
    expect(conclusaoDoPrimeiroDia({ inicioTurma: "2026-02-02", primeiraData: "2026-02-03" })).toBe(
      "Que rápido! Vocês começaram um dia depois do início da turma.",
    );
    expect(conclusaoDoPrimeiroDia({ inicioTurma: "2026-02-02", primeiraData: "2026-02-06" })).toMatch(
      /4 dias depois/,
    );
    expect(conclusaoDoPrimeiroDia({ inicioTurma: "2026-02-02", primeiraData: "2026-02-16" })).toBe(
      "Em 14 dias, vocês já estavam conversando.",
    );
    expect(conclusaoDoPrimeiroDia({ inicioTurma: "2026-02-02", primeiraData: "2026-04-01" })).toMatch(
      /um pouco depois da turma/,
    );
    // Sem turma, ou na trilha especialista, a frase não se arrisca.
    expect(conclusaoDoPrimeiroDia({ inicioTurma: null, primeiraData: "2026-02-03" })).toBeNull();
    expect(
      conclusaoDoPrimeiroDia({ inicioTurma: "2026-02-02", primeiraData: "2026-02-03", sessao: true }),
    ).toBeNull();
  });

  it("o relógio compara o total com uma tarde, meio dia e um dia", () => {
    expect(conclusaoDasHoras(7 * 60 + 15, "mentoria")).toBe("Mais do que uma tarde inteira de mentoria!");
    expect(conclusaoDasHoras(13 * 60, "mentoria")).toBe("Isso é mais do que meio dia de mentoria!");
    expect(conclusaoDasHoras(21 * 60, "programa")).toBe("Quase um dia inteiro de conversa!");
    expect(conclusaoDasHoras(10 * 60, "especialista")).toBe("Quase meio dia de sessões!");
    expect(conclusaoDasHoras(40)).toBe("Cada minuto contou.");
    // Cada marco da contagem tem a sua frase, e o fecho nunca a repete.
    for (const horas of HORAS_DOS_MARCOS) {
      expect(FRASES_DOS_MARCOS[horas]).toBeTruthy();
      expect(conclusaoDasHoras(horas * 60 + 30)).not.toBe(FRASES_DOS_MARCOS[horas]);
    }
    expect(FRASES_DOS_MARCOS[4]).toBe("Uma tarde inteira? Um pouco mais!");
  });

  it("o avanço, a nota e os combinados comentam o número", () => {
    expect(conclusaoDoAvanco(9, 10)).toBe("Esse match foi certeiro, hein!");
    expect(conclusaoDoAvanco(3, 10)).toMatch(/jornada é mais difícil/);
    expect(conclusaoDoAvanco(0, 0)).toBeNull();
    expect(conclusaoDaNota(4.8, "mentor")).toMatch(/Que incrível/);
    expect(conclusaoDaNota(3.2, "mentor")).toMatch(/sempre podemos melhorar/);
    expect(conclusaoDaNota(0, "mentor")).toBeNull();
    expect(conclusaoDosCombinados(5, 5)).toMatch(/tudo cumprido/);
    expect(conclusaoDosCombinados(0, 5)).toBeNull();
    expect(conclusaoDosEncontros({ realizados: 12, sessao: false, papel: "jovem" })).toBe("Que constância!");
    expect(conclusaoDoTempoJuntos({ dias: 200, semanas: 28, meses: 6 })).toBe("Meio ano lado a lado!");
    expect(conclusaoDoTempoJuntos({ dias: 20, semanas: 3, meses: 0 })).toBeNull();
  });

  it("nenhuma conclusão usa travessão", () => {
    const frases = [
      ...[0, 30, 90, 300, 500, 700, 760, 1000, 1300, 1450, 2000, 3000].map((m) => conclusaoDasHoras(m)),
      ...[0, 1, 3, 10, 30, 90].map((d) =>
        conclusaoDoPrimeiroDia({
          inicioTurma: "2026-01-01",
          primeiraData: new Date(Date.UTC(2026, 0, 1 + d)).toISOString(),
        }),
      ),
      ...[1, 2.5, 3.5, 4.2, 4.7, 5].flatMap((n) => [conclusaoDaNota(n, "mentor"), conclusaoDaNota(n, "jovem")]),
      ...[0, 4, 6, 9].map((s) => conclusaoDoAvanco(s, 10)),
      ...[1, 3, 8, 14, 20].flatMap((n) =>
        (["jovem", "mentor"] as const).flatMap((papel) => [
          conclusaoDosEncontros({ realizados: n, sessao: false, papel }),
          conclusaoDosEncontros({ realizados: n, sessao: true, papel }),
        ]),
      ),
      ...Object.values(FRASES_DOS_MARCOS),
    ];
    for (const frase of frases) expect(frase ?? "").not.toMatch(/[—–]/u);
  });
});
