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
    pendenteDesde: null, contestadoEm: null, contestacaoDesfecho: null, excecaoMotivo: null,
    kitPrevisto: "padrao", entregaStatus: "pendente", kitEntregue: null, entregueEm: null,
    entregaObs: null, rebaixadoEm: null,
  }],
  regularizacoes: [{
    id: "r1", participanteId: "p1", participanteNome: "Ana", duplaId: "d1", duplaRotulo: "Ana e Bia",
    numeros: [1, 2], criadoEm: "2026-12-01T00:00:00Z", anuladaEm: null,
    resumo: "Resumo objetivo da retomada", combinado: "Combinado de retomada",
    prazo72hEm: "2026-12-04T00:00:00Z",
  }],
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
      "Contestar regularização", "Anular regularização", "Aprovar cobertura", "Revogar cobertura",
    ]) expect(html).toContain(texto);
    expect(html).not.toContain("Configurar campanha");
    expect(html).not.toContain("Bootstrap");
  });
});
