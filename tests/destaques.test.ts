import { describe, expect, it } from "vitest";
import {
  formatarResumoCampanha,
  ITENS_ESTRUTURAIS_FORA_DESTAQUES,
  LIMITE_CARDS_DESTAQUE,
  montarDestaques,
  type AvisoDestaqueInput,
} from "@/lib/destaques";
import {
  derivarPendencias,
  filtrarPendenciasPromovidasHome,
} from "@/lib/pendencias-jovem";

function aviso(
  id: string,
  prioridade: AvisoDestaqueInput["prioridade"],
  titulo = `Aviso ${id}`
): AvisoDestaqueInput {
  return {
    id,
    prioridade,
    titulo,
    corpo: `Corpo do ${titulo}.`,
    created_at: "2026-12-03T12:00:00Z",
  };
}

describe("montarDestaques — curadoria e deduplicação (T016 / T018)", () => {
  it("0 cards quando não há pendências nem campanha nem avisos destacados", () => {
    const res = montarDestaques({
      superficie: "equipe",
      termoPendente: false,
      disponibilidadePendente: false,
      avisos: [aviso("n1", "normal", "Gravação disponível")],
    });
    expect(res.itens).toEqual([]);
    expect(res.temCampanha).toBe(false);
    expect(res.omitirAvisoIds).toEqual([]);
  });

  it("1 card operacional mantém nome acessível e destino originais", () => {
    const termoUnico = montarDestaques({
      superficie: "equipe",
      termoPendente: true,
    });
    expect(termoUnico.itens).toHaveLength(1);
    expect(termoUnico.itens[0]).toMatchObject({
      kind: "termo",
      titulo: "Assine o termo de adesão",
      permiteFaixaUnica: true,
      acaoPrincipal: { rotulo: "Assinar termo", href: "/assinar" },
    });

    const dispUnica = montarDestaques({
      superficie: "equipe",
      disponibilidadePendente: true,
    });
    expect(dispUnica.itens).toHaveLength(1);
    expect(dispUnica.itens[0]).toMatchObject({
      kind: "disponibilidade",
      titulo: "Conte quando você pode",
      permiteFaixaUnica: true,
      acaoPrincipal: { rotulo: "Informar horários", href: "/perfil" },
    });
  });

  it("limita em 5 cards totais e 2 avisos no máximo, com urgente sempre primeiro", () => {
    const res = montarDestaques({
      superficie: "equipe",
      termoPendente: true,
      disponibilidadePendente: true,
      perfilIncompleto: true,
      campanha: { ativa: true },
      documentosPendentes: [
        {
          id: "d1",
          slug: "termo-mentorando",
          titulo: "Termo",
          token: "tok1",
        },
      ],
      avisos: [
        aviso("imp1", "importante", "Importante 1"),
        aviso("urg1", "urgente", "Urgente 1"),
        aviso("imp2", "importante", "Importante 2"),
        aviso("n1", "normal", "Normal ignorado"),
      ],
    });

    expect(res.itens).toHaveLength(LIMITE_CARDS_DESTAQUE);
    expect(res.itens[0].kind).toBe("aviso_urgente");
    expect(res.itens[1].kind).toBe("campanha_slot");
    expect(res.itens[2].kind).toBe("termo");
    expect(res.itens[3].kind).toBe("documentos");
    expect(res.itens[4].kind).toBe("disponibilidade");
    expect(
      res.itens.filter(
        (i) => i.kind === "aviso_urgente" || i.kind === "aviso_importante"
      ).length
    ).toBeLessThanOrEqual(2);
    expect(res.omitirAvisoIds).toEqual(["urg1"]);
  });

  it("absorve termo e disponibilidade quando a campanha os assume", () => {
    const res = montarDestaques({
      superficie: "equipe",
      termoPendente: true,
      disponibilidadePendente: true,
      campanha: {
        ativa: true,
        absorveTermo: true,
        absorveDisponibilidade: true,
      },
      avisos: [aviso("imp1", "importante", "Plantão de apoio")],
    });

    expect(res.termoAbsorvido).toBe(true);
    expect(res.disponibilidadeAbsorvida).toBe(true);
    expect(res.itens.map((i) => i.kind)).toEqual([
      "campanha_slot",
      "aviso_importante",
    ]);
  });

  it("consolida múltiplos documentos em um único card e diferencia termo vs responsável vs expirado", () => {
    const comTermo = montarDestaques({
      superficie: "jovem",
      documentosPendentes: [
        {
          id: "resp-1",
          slug: "autorizacao-responsavel",
          titulo: "Autorização",
          token: "tok-resp",
        },
        {
          id: "termo-1",
          slug: "termo-mentorando",
          titulo: "Termo de participação",
          token: "tok-termo",
        },
      ],
    });
    expect(comTermo.itens).toHaveLength(1);
    expect(comTermo.itens[0]).toMatchObject({
      kind: "documentos",
      tom: "warn",
      metaDireita: "+1 pendente",
      acaoPrincipal: { rotulo: "Assinar termo", href: "/assinar/tok-termo" },
      acaoSecundaria: { rotulo: "Ver todos", href: "/jovem#docs-titulo" },
    });
    expect(comTermo.omitirDocumentIds).toEqual(["resp-1", "termo-1"]);
    expect(comTermo.omitirPendenciaIds).toEqual(["doc:resp-1", "doc:termo-1"]);

    const soResp = montarDestaques({
      superficie: "jovem",
      documentosPendentes: [
        {
          id: "resp-1",
          slug: "autorizacao-responsavel",
          titulo: "Autorização",
          token: "tok-resp",
        },
      ],
    });
    expect(soResp.itens[0]).toMatchObject({
      kind: "documentos",
      tom: "info",
      eyebrow: "Para seu responsável",
      acaoPrincipal: { rotulo: "Encaminhar link", href: "/assinar/tok-resp" },
    });

    const expirado = montarDestaques({
      superficie: "jovem",
      documentosPendentes: [
        {
          id: "exp-1",
          slug: "termo-mentorando",
          titulo: "Termo",
          token: null,
          expirado: true,
        },
      ],
    });
    expect(expirado.itens[0]).toMatchObject({
      kind: "documentos",
      tom: "neutro",
      icone: "hourglass",
    });
    if (expirado.itens[0].kind !== "campanha_slot") {
      expect(expirado.itens[0].acaoPrincipal).toBeUndefined();
    }
  });

  it("coordenação pura nunca inclui campanha pessoal e ignora plantão como tipo dedicado", () => {
    const res = montarDestaques({
      superficie: "coordenacao",
      termoPendente: true,
      campanha: { ativa: true, absorveTermo: true },
      avisos: [
        aviso("imp1", "importante", "Plantão de apoio sexta às 18h"),
        aviso("imp2", "importante", "Supervisão geral"),
      ],
    });

    expect(res.temCampanha).toBe(false);
    expect(res.termoAbsorvido).toBe(false);
    expect(res.itens.map((i) => i.kind)).toEqual([
      "termo",
      "aviso_importante",
      "aviso_importante",
    ]);
    for (const item of res.itens) {
      expect(item.kind).not.toBe("plantao");
      expect(ITENS_ESTRUTURAIS_FORA_DESTAQUES as readonly string[]).not.toContain(
        item.kind
      );
    }
  });

  it("separa requisitos binários do kit dos pontos da trilha sem hardcodar denominador", () => {
    const resumo = formatarResumoCampanha({
      requisitosConcluidos: 2,
      requisitosTotal: 3,
      pontosAtuais: 95,
      metaPontos: 170,
    });
    expect(resumo.requisitosLabel).toBe("Requisitos do kit: 2 de 3");
    expect(resumo.pontosLabel).toBe("Pontos na trilha: 95 de 170 pts");
  });

  it("filtra apenas doc:* e aviso:* promovidos na Home sem afetar outros tipos nem derivarPendencias da agenda", () => {
    const brutas = derivarPendencias({
      hoje: "2026-12-03",
      encontros: [],
      avaliacoes: [
        {
          id: "enc-1",
          rotulo: "1º encontro",
          realizadoEm: "2026-12-02T14:00:00Z",
        },
      ],
      documentos: [
        {
          id: "doc-1",
          slug: "termo-mentorando",
          titulo: "Termo",
          status: "pendente",
          token: "tok-1",
        },
      ],
      combinados: [],
      sugestoes: [],
      avisos: [
        {
          id: "av-1",
          titulo: "Aviso importante",
          prioridade: "importante",
          criadoEm: "2026-12-03T10:00:00Z",
        },
      ],
      retro: [],
    });

    // Motor puro segue intacto para /jovem/agenda
    expect(brutas.map((p) => p.id)).toEqual([
      "doc:doc-1",
      "avaliacoes",
      "aviso:av-1",
    ]);
    expect(brutas[0].destaque).toBe(true);

    const destaques = montarDestaques({
      superficie: "jovem",
      documentosPendentes: [
        {
          id: "doc-1",
          slug: "termo-mentorando",
          titulo: "Termo",
          token: "tok-1",
        },
      ],
      avisos: [aviso("av-1", "importante", "Aviso importante")],
    });

    // Passar IDs não-promovíveis (ex.: "avaliacoes") também é ignorado
    const filtradas = filtrarPendenciasPromovidasHome(brutas, [
      ...destaques.omitirPendenciaIds,
      "avaliacoes",
    ]);

    expect(filtradas.totalAntes).toBe(3);
    expect(filtradas.omitidos).toBe(2);
    expect(filtradas.pendencias.map((p) => p.id)).toEqual(["avaliacoes"]);
    // Novo primeiro item herda destaque preenchido
    expect(filtradas.pendencias[0].destaque).toBe(true);
  });
});
