// @vitest-environment jsdom

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PainelOperacionalCampanha } from "@/components/campanha-operacao/painel-operacional";
import type { PainelOperacionalVM } from "@/lib/campanha-operacional";

const dados: PainelOperacionalVM = {
  campanha: { id: "deixa-em-dia", inicio: "2026-12-01", fim: "2026-12-20", ativa: true, d0Em: "2026-12-01T00:00:00Z", entregaLiberadaEm: null },
  campanhas: [],
  previaContagens: { padrao: 1, completo: 1, total: 2 },
  participantes: [{
    profileId: "p1", nome: "Ana", trilha: "mentor_com_dupla", s0: 2, pontos: 90,
    kitPadraoEm: "2026-12-10T00:00:00Z", kitCompletoEm: null, kitCompletoVia: null,
    pendenteDesde: null, contestadoEm: null, contestadoPorId: null, contestadoMotivo: null,
    contestacaoDesfecho: null, desfechoEm: null, desfechoPorId: null, desfechoMotivo: null, excecaoMotivo: null,
    kitPrevisto: "padrao", entregaStatus: "pendente", kitEntregue: null, entregueEm: null,
    entregaObs: null, rebaixadoEm: null,
  }],
  regularizacoes: [{
    id: "r1", participanteId: "p1", participanteNome: "Ana", duplaId: "d1", duplaRotulo: "Ana e Bia",
    numeros: [1, 2], criadoEm: "2026-12-01T00:00:00Z", anuladaEm: null,
    resumo: "Resumo objetivo da retomada", combinado: "Combinado de retomada",
    prazo72hEm: "2026-12-04T00:00:00Z",
    participantesDupla: [
      {
        profileId: "p1", nome: "Ana", papel: "mentor", emCampanha: true,
        pendenteDesde: "2026-12-01T00:00:00Z", kitCompletoEm: null,
        contestadoEm: "2026-12-02T00:00:00Z", contestadoPorNome: "Coordenadora",
        contestadoMotivo: "Encontro sem registro válido",
        contestacaoDesfecho: null, desfechoEm: null, desfechoPorNome: null, desfechoMotivo: null,
      },
      {
        profileId: "p2", nome: "Bia", papel: "jovem", emCampanha: true,
        pendenteDesde: "2026-12-01T00:00:00Z", kitCompletoEm: null,
        contestadoEm: null, contestadoPorNome: null, contestadoMotivo: null,
        contestacaoDesfecho: null, desfechoEm: null, desfechoPorNome: null, desfechoMotivo: null,
      },
    ],
  }],
  coberturas: [{
    chave: "r1:d2:2026-12-03T00:00:00Z",
    coberturaIds: ["c1", "c2"],
    origemAnistiaId: "r1",
    duplaOrigemRotulo: "Ana e Bia",
    duplaSucessoraId: "d2",
    duplaSucessoraRotulo: "Caio e Bia",
    numeros: [1, 2],
    motivo: "Remanejo com continuidade",
    aprovadoPorNome: "Coordenadora",
    aprovadoEm: "2026-12-03T00:00:00Z",
  }],
  coberturasDisponiveis: true,
  rematches: [{
    regularizacaoId: "r1", duplaOrigemId: "d1", duplaOrigemRotulo: "Ana e Bia",
    duplaSucessoraId: "d2", duplaSucessoraRotulo: "Caio e Bia", numeros: [1, 2],
  }],
};

describe("painel operacional da coordenação", () => {
  it("expõe as operações auditadas sem bootstrap", () => {
    const html = renderToStaticMarkup(<PainelOperacionalCampanha dados={dados} />);
    for (const texto of [
      "Prévia de separação", "Liberar entregas", "Conceder exceção",
      "Contestar kit de Bia", "Anular regularização", "Aprovar cobertura", "Revogar cobertura",
    ]) expect(html).toContain(texto);
    expect(html).not.toContain("Configurar campanha");
    expect(html).not.toContain("Bootstrap");
  });
});

describe("fila de revisão por participante", () => {
  it("mostra autor, motivo e janela da contestação e separa pendente de sem contestação", () => {
    const html = renderToStaticMarkup(<PainelOperacionalCampanha dados={dados} />);
    expect(html).toContain("Contestações pendentes");
    expect(html).toContain("Contestada por Coordenadora");
    expect(html).toContain("Encontro sem registro válido");
    expect(html).toContain("Janela de contestação");
    expect(html).toContain("Rejeitar contestação de Ana");
    expect(html).toContain("Contestar kit de Bia");
    expect(html).not.toContain("Contestar kit de Ana");
  });

  it("agrupa cobertura viva com revogação sem digitação de id", () => {
    const html = renderToStaticMarkup(<PainelOperacionalCampanha dados={dados} />);
    expect(html).toContain("Coberturas vivas");
    expect(html).toContain("Remanejo com continuidade");
    expect(html).not.toContain("Id da cobertura");
  });

  it("avisa quando a view de coberturas ainda não responde no ambiente", () => {
    const html = renderToStaticMarkup(
      <PainelOperacionalCampanha dados={{ ...dados, coberturas: [], coberturasDisponiveis: false }} />,
    );
    expect(html).toContain("campanha_rematch_coberturas_coordenacao");
    expect(html).not.toContain("Id da cobertura");
  });
});
