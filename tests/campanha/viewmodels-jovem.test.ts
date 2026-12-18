import { describe, expect, it } from "vitest";
import {
  EXEMPLO_JOVEM_60_CONQUISTA,
  EXEMPLO_JOVEM_70_PENDENTE,
  EXEMPLO_PAGINA_JOVEM_60,
  EXEMPLO_PAGINA_JOVEM_70,
} from "@/components/campanha/shared/fixtures";
import {
  ITENS_FISICOS_KIT,
  NOTA_ESTOQUE_PADRAO,
  ROTULO_CONTADORES_ENCONTROS,
  ROTULO_ENTREGA,
} from "@/components/campanha/shared/formatadores";

describe("contrato compartilhado do jovem com dois kits", () => {
  it("ResumoCampanhaJovemVM expõe kitPadrao, kitCompleto, espera e progresso da régua dinâmica", () => {
    expect(EXEMPLO_JOVEM_70_PENDENTE.kitPadrao.nivel).toBe("padrao");
    expect(EXEMPLO_JOVEM_70_PENDENTE.kitCompleto.nivel).toBe("completo");
    expect(EXEMPLO_JOVEM_70_PENDENTE.esperaKitCompleto.estado).toBe("pendente_requisitos");
    expect(EXEMPLO_JOVEM_70_PENDENTE.progressoKitCompleto.texto).toBe("12 de 16 passos");
    expect(EXEMPLO_JOVEM_70_PENDENTE.autorizacaoResponsavelPendente).toBe(true);
    expect(EXEMPLO_JOVEM_70_PENDENTE.kitPadrao.total).toBe(3);
    expect(EXEMPLO_JOVEM_70_PENDENTE.kitPadrao.requisitos.map((r) => r.chave)).not.toContain(
      "jovem:autorizacao_responsavel"
    );
    expect("kit" in EXEMPLO_JOVEM_70_PENDENTE).toBe(false);
    expect("kitTravadoEm" in EXEMPLO_JOVEM_70_PENDENTE).toBe(false);
  });

  it("fixture de conquista trava os dois níveis em datas separadas", () => {
    expect(EXEMPLO_JOVEM_60_CONQUISTA.kitPadrao.completo).toBe(true);
    expect(EXEMPLO_JOVEM_60_CONQUISTA.kitCompleto.completo).toBe(true);
    expect(EXEMPLO_JOVEM_60_CONQUISTA.kitPadraoTravadoEm).toBeTruthy();
    expect(EXEMPLO_JOVEM_60_CONQUISTA.kitCompletoTravadoEm).toBeTruthy();
    expect(EXEMPLO_JOVEM_60_CONQUISTA.esperaKitCompleto.estado).toBe("travado");
  });

  it("PaginaCampanhaJovemVM separa checklist do kit padrão, completo e participação", () => {
    expect(EXEMPLO_PAGINA_JOVEM_70.checklistKitPadrao).toHaveLength(3);
    expect(EXEMPLO_PAGINA_JOVEM_70.resumo.kitPadrao.total).toBe(3);
    expect(EXEMPLO_PAGINA_JOVEM_70.checklistKitCompleto[0]).toMatchObject({
      chave: "jovem:encontros_esperados_menos_um",
      cumprido: false,
    });
    expect(EXEMPLO_PAGINA_JOVEM_60.checklistKitCompleto[0]?.cumprido).toBe(true);
    expect("checklistKit" in EXEMPLO_PAGINA_JOVEM_70).toBe(false);
  });

  it("catálogo físico não tem nível paralelo jovem e a entrega usa endereço do perfil", () => {
    expect(Object.keys(ITENS_FISICOS_KIT).sort()).toEqual(["completo", "padrao"]);
    expect(ITENS_FISICOS_KIT.completo.map((item) => item.id)).toContain("copo");
    expect(NOTA_ESTOQUE_PADRAO).toBe(
      "Brindes sujeitos ao estoque desta edição. O envio usa o endereço do seu perfil."
    );
    expect(NOTA_ESTOQUE_PADRAO).not.toContain("sem coletar endereço");
  });

  it("contadores e entrega usam vocabulário enxuto", () => {
    expect(ROTULO_CONTADORES_ENCONTROS).toEqual({
      realizadosComRegistro: "Realizados com registro",
      resolvidosPorPlano: "Por plano",
      regularizadosPorResumo: "Regularizados",
    });
    expect(ROTULO_ENTREGA.nao_aplicavel).toBe("A desbloquear");
    expect(ROTULO_ENTREGA.aguardando_combinado).toBe("Preparando envio");
    expect(ROTULO_ENTREGA.bloqueada_revisao).toBe("Envio pausado");
  });
});
