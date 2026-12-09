import { describe, expect, it } from "vitest";
import {
  bilheteDaLiza,
  escolherFato,
  fatosDaAtividade,
  janelaDaAtividade,
  sequenciaDeVisitas,
} from "./retrospectiva-atividade";
import {
  dadosStoriesDaJovem,
  medidaDeTempo,
  tempoRegistrado,
} from "./retrospectiva-stories";
import { dadosRetrospectivaJovem } from "./retrospectiva";
import {
  modelosDaEdicao,
  tintaDoCartaz,
  trocarTinta,
} from "@/components/retrospectiva/cartaz-impresso";

describe("lembranças privadas da edição", () => {
  it("agrupa por segunda em São Paulo, atravessa o ano e interrompe semanas ausentes", () => {
    const visitas = [
      "2025-12-22T16:00Z",
      "2026-01-05T01:00Z",
      "2026-01-05T03:10Z",
      "2026-01-26T15:00Z",
      "2026-01-26T18:00Z",
      "inválida",
    ];
    expect(sequenciaDeVisitas(visitas.reverse())).toEqual({
      quantidade: 3,
      inicio: "2025-12-22",
      fim: "2026-01-05",
    });
    expect(fatosDaAtividade(visitas, null)[0].contexto).toMatch(/2025.*2026/);
  });

  it("intersecta edição e retenção sem recuperar um período de visitas expirado", () => {
    const agora = new Date("2026-12-08T14:00Z");
    const janela = janelaDaAtividade("2026-02-01", "2026-07-04", agora)!;
    expect(janela.visitasDesde > janela.fim).toBe(true);
    expect(janela.fim).toBe("2026-07-05T02:59:59.999Z");
    expect(janelaDaAtividade("2027-01-01", null, agora)).toBeNull();
    expect(janelaDaAtividade(null, null, agora)).toBeNull();
  });

  it("preserva a meta registrada e ignora uma escolha inventada pelo editor", () => {
    const fatos = fatosDaAtividade([], 8, {
      metas: {
        total: 2,
        atingidas: 1,
        atingidasLista: [{ titulo: "Terminar o portfólio", atingidaEm: null }],
      },
      areas: [{ rotulo: "Rotina", inicial: 3, formal: 7 }],
    });
    expect(escolherFato(fatos, "10 aberturas da roda")).toBe(fatos[0]);
    expect(fatos[0].contexto).toContain("Terminar o portfólio");
    expect(escolherFato(fatos, "roda")).toMatchObject({
      destaque: "De 3 para 7.",
      quantidade: 4,
    });
    expect(escolherFato(fatos, "materiais")?.destaque).toBe(
      "Você explorou 8 materiais do acervo.",
    );
    expect(escolherFato(fatosDaAtividade([], 1))).toBeNull();
  });

  it("diferencia pouco uso, companhia, fonte indisponível e chat desativado", () => {
    expect(bilheteDaLiza(1, true)?.chamada).toBe(
      "Você me mandou uma mensagem.",
    );
    expect(bilheteDaLiza(19, true)).toMatchObject({
      expressao: "feliz",
      chamada: "Você me mandou 19 mensagens.",
    });
    expect(bilheteDaLiza(0, true)?.fala).toContain("tô por aqui");
    expect(bilheteDaLiza(null, true)?.chamada).not.toMatch(
      /nunca|zero|nenhuma/,
    );
    expect(bilheteDaLiza(null, false)).toBeNull();
    expect(bilheteDaLiza(2, true)?.fala).toBe(
      "Gostei de conversar com você. Quando quiser, tô por aqui.",
    );
    expect(bilheteDaLiza(2, false)?.fala).toBe("Gostei de conversar com você.");
    expect(bilheteDaLiza(0, true)?.chamada).toBe("Um recado pra você.");
  });

  it("conta uma sessão física uma vez e só publica tempo quando todas têm duração", () => {
    const enc = {
      id: "1",
      sessao_id: "grupo",
      status: "realizado",
      duracao_min: 75,
    };
    expect(tempoRegistrado([enc, { ...enc, id: "2" }])).toBe(75);
    expect(
      tempoRegistrado([
        enc,
        { ...enc, id: "2", sessao_id: null, duracao_min: null },
      ]),
    ).toBeNull();
    expect(medidaDeTempo(75)).toMatchObject({
      valor: 1,
      curto: "1h15",
      legenda: "hora e 15 minutos em dupla",
    });
    expect(medidaDeTempo(40)?.legenda).toBe("minutos em dupla");
  });

  it("monta a edição do acervo com dados da jovem e datas no fuso do programa", () => {
    const encontro = {
      id: "e",
      numero: 2,
      status: "realizado",
      duracao_min: 90,
      data_hora: "2026-05-04T01:00:00Z",
      realizado_em: null,
    };
    const dados = dadosRetrospectivaJovem({
      dupla: {
        trilha: "dpp",
        status: "concluida",
        iniciada_em: "2026-05-01",
        encerrada_em: null,
        mentorNome: "Mentor",
      },
      mentoradoNome: "Ana Silva",
      inicioTurma: "2026-05-03T01:00:00Z",
      cronograma: [],
      encontros: [encontro],
      temas: [{ numero: 2, tema: "Currículo" }],
      combinados: [
        {
          descricao: "Separar referências",
          status: "atrasado",
          prazo: null,
          created_at: null,
        },
      ],
      desbloqueada: true,
    });
    const edicao = dadosStoriesDaJovem(dados, [encontro], "Turma teste");
    expect(edicao).toMatchObject({
      nome: "Ana",
      inicioTurma: "2026-05-02",
      minutosEmDupla: 90,
      encontros: [{ dataCurta: "3 de maio", tema: "Currículo" }],
      combinados: [{ status: "em_aberto", titulo: "Separar referências" }],
    });
    expect(edicao.roda).toBeNull();
    expect(modelosDaEdicao(edicao).map(m => m.id)).not.toContain("combinados");
    expect(modelosDaEdicao({
      ...edicao,
      combinados: [{ id: "1", status: "feito", titulo: "Separar referências" }],
    }).map(m => m.nome)).toContain("Do papel");
  });

  it("percorre as cinco tintas de cada cartaz e conserva as escolhas dos vizinhos", () => {
    let cores = trocarTinta("resumo", undefined);
    expect(tintaDoCartaz("resumo", cores).nome).toBe("Amarelo");
    cores = trocarTinta("tempo", cores);
    expect(tintaDoCartaz("tempo", cores).nome).toBe("Papel");
    for (let i = 0; i < 4; i++) cores = trocarTinta("resumo", cores);
    expect(tintaDoCartaz("resumo", cores).nome).toBe("Lima");
    expect(tintaDoCartaz("tempo", cores).nome).toBe("Papel");
  });
});
