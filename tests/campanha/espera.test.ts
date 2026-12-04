import { describe, expect, it } from "vitest";
import {
  avaliarEsperaKit,
  planejarTravaKit,
  podeAbrirContestacao,
} from "@/lib/campanha";
import { JANELA, dth } from "./helpers";

const envio = dth("2026-12-01", "10:00");

function input(over: Record<string, unknown> = {}) {
  return {
    agora: dth("2026-12-02", "10:00"),
    janela: JANELA,
    requisitosCumpridos: true,
    temRegularizacaoViva: true,
    pendenteDesde: envio,
    ...over,
  } as Parameters<typeof avaliarEsperaKit>[0];
}

describe("máquina pura de espera e contestação de 72h", () => {
  it("antes de 72h não trava e mostra confirmação na data do prazo", () => {
    const estado = avaliarEsperaKit(input());
    expect(estado.estado).toBe("em_espera");
    expect(estado.copy).toBe("Requisitos cumpridos · confirmação em 04/12/2026");
    expect(planejarTravaKit(input()).motivo).toBe("aguardando_72h");
  });

  it("silêncio após 72h trava na consolidação", () => {
    const r = planejarTravaKit(input({ agora: dth("2026-12-04", "10:00") }));
    expect(r.deveTravar).toBe(true);
    expect(r.motivo).toBe("prazo_atingido");
  });

  it("contestação pode abrir desde o envio mesmo com requisitos pendentes e bloqueia a trava", () => {
    const abertura = input({
      requisitosCumpridos: false,
      agora: dth("2026-12-02", "09:00"),
    });
    expect(podeAbrirContestacao(abertura)).toBe(true);
    expect(avaliarEsperaKit(abertura).copy).toBeNull();
    const pendente = input({
      agora: dth("2026-12-05", "09:00"),
      contestacao: { criadaEm: dth("2026-12-02", "09:00"), desfecho: null },
    });
    expect(planejarTravaKit(pendente)).toMatchObject({
      deveTravar: false,
      motivo: "contestacao_pendente",
    });
    expect(avaliarEsperaKit(pendente).copy).toBe("Em revisão pela coordenação");
  });

  it("contestação é única e fecha exatamente em âncora + 72h", () => {
    expect(podeAbrirContestacao(input({ agora: dth("2026-12-04", "09:59") }))).toBe(true);
    expect(podeAbrirContestacao(input({ agora: dth("2026-12-04", "10:00") }))).toBe(false);
    expect(
      podeAbrirContestacao(
        input({
          agora: dth("2026-12-02", "10:00"),
          contestacao: { criadaEm: dth("2026-12-02", "08:00"), desfecho: "rejeitada" },
        })
      )
    ).toBe(false);
  });

  it("rejeição mantém a âncora e não reinicia, encurta nem estende a espera", () => {
    const rejeitadaDepois = input({
      agora: dth("2026-12-05", "08:00"),
      contestacao: { criadaEm: dth("2026-12-02", "08:00"), desfecho: "rejeitada" },
    });
    expect(planejarTravaKit(rejeitadaDepois)).toMatchObject({
      deveTravar: true,
      motivo: "prazo_atingido",
    });
    const rejeitadaAntes = input({
      agora: dth("2026-12-03", "08:00"),
      contestacao: { criadaEm: dth("2026-12-02", "08:00"), desfecho: "rejeitada" },
    });
    expect(planejarTravaKit(rejeitadaAntes).motivo).toBe("aguardando_72h");
  });

  it("desfecho procedente não bloqueia trava que já não depende de regularização viva", () => {
    expect(
      planejarTravaKit(
        input({
          agora: dth("2026-12-05", "08:00"),
          temRegularizacaoViva: false,
          pendenteDesde: null,
          contestacao: { criadaEm: dth("2026-12-02", "08:00"), desfecho: "procedente" },
        })
      )
    ).toMatchObject({ deveTravar: true, motivo: "sem_espera" });
  });

  it("espera aberta dentro da janela vence depois do fim avaliando requisitos do fim", () => {
    const janela = { inicio: "2026-12-01", fim: "2026-12-10" };
    const r = planejarTravaKit(
      input({
        agora: dth("2026-12-12", "10:00"),
        janela,
        pendenteDesde: dth("2026-12-09", "10:00"),
        requisitosCumpridos: false,
        requisitosCumpridosNoFim: true,
      })
    );
    expect(r.deveTravar).toBe(true);
    const semRequisitoNoFim = planejarTravaKit(
      input({
        agora: dth("2026-12-12", "10:00"),
        janela,
        pendenteDesde: dth("2026-12-09", "10:00"),
        requisitosCumpridos: true,
        requisitosCumpridosNoFim: false,
      })
    );
    expect(semRequisitoNoFim.motivo).toBe("requisitos_pendentes");
  });

  it("envio no dia 1 e requisitos no dia 10: contesta nos dias 1–4, trava no dia 10 e recusa contestação no dia 10", () => {
    const base = {
      janela: JANELA,
      temRegularizacaoViva: true,
      pendenteDesde: envio,
    };
    expect(
      podeAbrirContestacao({ ...base, agora: dth("2026-12-01", "10:00"), requisitosCumpridos: false })
    ).toBe(true);
    expect(
      podeAbrirContestacao({ ...base, agora: dth("2026-12-04", "09:00"), requisitosCumpridos: false })
    ).toBe(true);
    expect(
      podeAbrirContestacao({ ...base, agora: dth("2026-12-10", "09:00"), requisitosCumpridos: true })
    ).toBe(false);
    expect(
      planejarTravaKit({
        ...base,
        agora: dth("2026-12-10", "09:00"),
        requisitosCumpridos: true,
      }).deveTravar
    ).toBe(true);
  });

  it("pós-fim sem snapshot congelado falha fechado, mesmo com requisito atual verdadeiro", () => {
    const janela = { inicio: "2026-12-01", fim: "2026-12-10" };
    const semSnapshot = input({
      agora: dth("2026-12-12", "10:00"),
      janela,
      pendenteDesde: dth("2026-12-09", "10:00"),
      requisitosCumpridos: true,
    });
    expect(planejarTravaKit(semSnapshot)).toMatchObject({
      deveTravar: false,
      motivo: "requisitos_pendentes",
    });
    expect(avaliarEsperaKit(semSnapshot).estado).toBe("pendente_requisitos");
  });

  it("regularização viva sem âncora é estado inválido e nunca travável", () => {
    const semAncora = input({
      pendenteDesde: null,
      requisitosCumpridos: false,
      agora: dth("2026-12-05", "10:00"),
    });
    expect(avaliarEsperaKit(semAncora).estado).toBe("estado_invalido");
    expect(planejarTravaKit(semAncora)).toMatchObject({
      deveTravar: false,
      motivo: "estado_invalido",
    });
  });

  it("sem regularização viva o kit não passa por espera", () => {
    expect(
      planejarTravaKit(
        input({ temRegularizacaoViva: false, pendenteDesde: null, agora: dth("2026-12-01", "10:00") })
      )
    ).toMatchObject({ deveTravar: true, motivo: "sem_espera" });
  });
});
