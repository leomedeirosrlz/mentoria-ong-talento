// @vitest-environment jsdom

import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  TETOS_CALCULADOS,
  avaliarEsperaKit,
  calcularProgressoKitCompletoJovem,
  estadoKitCompletoJovem,
  estadoKitPadraoJovem,
} from "@/lib/campanha";
import { CardCampanhaAdulto, CardCampanhaJovem } from "@/components/campanha/cards";
import {
  kitCompletoDesbloqueadoAdulto,
  montarMarcosAdulto,
} from "@/components/campanha/cards/card-campanha-adulto";
import { montarMarcosJovem } from "@/components/campanha/cards/card-campanha-jovem";
import { WizardRegularizacao } from "@/components/campanha/anistia";
import { formatarListaPassos } from "@/components/campanha/shared/formatadores";
import { TrilhaMarcosCampanha } from "@/components/campanha/shared/trilha-marcos-campanha";
import {
  EXEMPLO_ADULTO_EM_REVISAO,
  EXEMPLO_ADULTO_ENCERRADA,
  EXEMPLO_ADULTO_ESPERA_72H,
  EXEMPLO_ADULTO_INELEGIVEL,
  EXEMPLO_ADULTO_PADRAO_GARANTIDO,
  EXEMPLO_ADULTO_PENDENCIAS,
  EXEMPLO_ADULTO_REVISAO_POS_TRAVA,
  EXEMPLO_ADULTO_SEM_DUPLA,
  EXEMPLO_ADULTO_TRAVADO,
  EXEMPLO_AGORA,
  EXEMPLO_JANELA,
  EXEMPLO_JOVEM_60_CONQUISTA,
  EXEMPLO_JOVEM_70_PENDENTE,
  EXEMPLO_JOVEM_ENCERRADA,
  EXEMPLO_PASSOS_REGULARIZACAO,
} from "@/components/campanha/shared/fixtures";
import type {
  PayloadRegularizacao,
  ResumoCampanhaJovemVM,
} from "@/components/campanha/shared/tipos";
import { botao, clicar, digitar, montar } from "./dom";

function assertSemTermosProibidos(htmlOuTexto: string) {
  const textoVisivel = htmlOuTexto.replace(/<[^>]+>/g, " ");
  expect(textoVisivel.toLowerCase()).not.toContain("anistia");
  expect(textoVisivel).not.toContain("—");
}

describe("CardCampanhaAdulto (T028)", () => {
  it("fase desligada retorna vazio", () => {
    const html = renderToStaticMarkup(
      <CardCampanhaAdulto
        resumo={{ ...EXEMPLO_ADULTO_PENDENCIAS, fase: "desligada" }}
      />
    );
    expect(html).toBe("");
  });

  it("fase inelegivel exibe motivo calmo, badge Participação e link neutro sem trilha", () => {
    const html = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_INELEGIVEL} />
    );
    expect(html).toContain(EXEMPLO_ADULTO_INELEGIVEL.motivoInelegivel!);
    expect(html).toContain("Participação");
    expect(html).toContain("Conheça a campanha");
    expect(html).toContain("Ver campanha");
    expect(html).not.toContain("data-trilha-marcos");
    assertSemTermosProibidos(html);

    const htmlFallback = renderToStaticMarkup(
      <CardCampanhaAdulto
        resumo={{ ...EXEMPLO_ADULTO_INELEGIVEL, motivoInelegivel: null }}
      />
    );
    expect(htmlFallback).toContain(
      "Você acompanha esta edição pela equipe, sem kit individual."
    );
  });

  it("fase ativa com pendências usa trilha de marcos e uma linha de estado, sem copy de espera", () => {
    const html = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_PENDENCIAS} />
    );
    expect(html).toContain('data-trilha-marcos="lime"');
    expect(html).toContain("/campanha-031/kits/thumb-kit-padrao.webp");
    expect(html).toContain("/campanha-031/kits/thumb-kit-completo.webp");
    expect(html).toContain("Kit padrão: 2 de 3 passos");
    expect(html).toContain("Falta: assinar o termo");
    expect(html).toContain("65 de 170 pts");
    expect(html).toContain("Complete os passos e garanta seu kit");
    expect(html).toContain("Abrir campanha");
    expect(html).not.toContain("em confirmação");
    expect(html).not.toContain("Inclui:");
    expect(html).not.toContain("Explorar kit em 3D");
    expect(html).not.toContain("a consolidar");
    expect(html).not.toContain("Em análise pela coordenação");
    assertSemTermosProibidos(html);
  });

  it("FR-033: com regularização viva e requisitos incompletos NÃO exibe copy de espera ou análise", () => {
    const html = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_PADRAO_GARANTIDO} />
    );
    expect(html).toContain('data-marco-id="kit-padrao" data-marco-estado="desbloqueado"');
    expect(html).toContain("Desbloqueado");
    expect(html).toContain("Kit completo: 4 de 5 passos");
    expect(html).not.toContain("Passos concluídos · confirmação");
    expect(html).not.toContain("Em análise pela coordenação");
    assertSemTermosProibidos(html);
  });

  it("FR-033: em espera de 72h exibe copy exata", () => {
    const html = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_ESPERA_72H} />
    );
    expect(html).toContain("Passos concluídos · confirmação em");
    expect(html).toContain("Confirmando");
    assertSemTermosProibidos(html);
  });

  it("FR-033: em análise exibe copy neutra exata sem expor motivo", () => {
    const html = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_EM_REVISAO} />
    );
    expect(html).toContain("Em análise pela coordenação");
    assertSemTermosProibidos(html);
  });

  it("kit completo travado, sem dupla e revisão pós-trava (FR-031)", () => {
    const travadoHtml = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_TRAVADO} />
    );
    expect(travadoHtml).toContain('data-marco-id="kit-completo" data-marco-estado="desbloqueado"');
    expect(travadoHtml).toContain("Envio combinado");
    expect(travadoHtml).toContain("175 de 190 pts");
    expect(travadoHtml).not.toContain("em confirmação");

    const semDuplaHtml = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_SEM_DUPLA} />
    );
    expect(semDuplaHtml).toContain("Via coordenação");
    expect(semDuplaHtml).toContain(
      "Kit padrão desbloqueado. A coordenação libera o kit completo."
    );
    expect(semDuplaHtml).toContain("Confira seu kit padrão");
    expect(semDuplaHtml).not.toContain("Confira seu kit padrão da campanha");
    expect(semDuplaHtml).not.toContain("bg-white/[0.06]");
    assertSemTermosProibidos(semDuplaHtml);

    const posTravaHtml = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_REVISAO_POS_TRAVA} />
    );
    expect(posTravaHtml).toContain("Em análise");
    expect(posTravaHtml).toContain(
      "Sua conquista está salva. O envio aguarda revisão da coordenação."
    );
    assertSemTermosProibidos(posTravaHtml);
  });

  it("FR-025: encerrada para de incentivar passos e mostra resultado e entrega", () => {
    const html = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_ENCERRADA} />
    );
    expect(html).toContain("Kit completo desbloqueado");
    expect(html).toContain("Entregue");
    expect(html).toContain("Ver conquistas");
    expect(html).not.toContain("Assinar termo");
    expect(html).not.toContain("Regularizar");
    assertSemTermosProibidos(html);
  });
});

describe("CardCampanhaJovem (T029)", () => {
  it("usa 2 kits com TrilhaMarcosCampanha, denominador 3 no padrão, teto 70 e regra M-4 sem travar a trilha (B1)", () => {
    expect(EXEMPLO_JOVEM_70_PENDENTE.kitPadrao.total).toBe(3);
    expect(EXEMPLO_JOVEM_70_PENDENTE.kitPadrao.cumpridos).toBe(2);
    expect(EXEMPLO_JOVEM_70_PENDENTE.kitPadrao.completo).toBe(false);
    const html = renderToStaticMarkup(
      <CardCampanhaJovem resumo={EXEMPLO_JOVEM_70_PENDENTE} />
    );
    expect(html).toContain('data-trilha-marcos="destaque"');
    expect(html).toContain("/campanha-031/kits/thumb-kit-padrao.webp");
    expect(html).toContain("/campanha-031/kits/thumb-kit-completo.webp");
    expect(html).toContain("2 de 3 passos");
    expect(html).toContain("35 de 70 pts");
    expect(html).toContain("Falta: assinar o documento próprio");
    expect(html).toContain("12 de 16 passos");
    expect(html).toContain("Complete os passos e garanta seu kit");
    expect(html).toContain("Abrir campanha");
    expect(html).not.toContain("em confirmação");
    expect(html).not.toContain("Explorar kit em 3D");
    expect(html).not.toContain("Desbloqueado");
    expect(html).not.toContain("a consolidar");
    expect(html.toLowerCase()).not.toContain("regulariza");
    expect(html.toLowerCase()).not.toContain("mentor");
    assertSemTermosProibidos(html);

    // Estado real derivado B1 (cenário 1): 3/3 passos próprios + 12/16 encontros + autorização pendente
    const fatos3de3 = {
      onboardingConcluido: true,
      disponibilidadePreenchida: true,
      termoProprioAssinado: true,
      autorizacaoResponsavelPendente: true,
      existeEncontroAvaliavel: true,
      avaliacaoEnviada: true,
      feedbackEnviado: false,
    } as const;
    const encontros12de16 = {
      esperados: 17,
      numerosRealizados: [1, 2, 3, 4],
      numerosRegularizados: [5, 6, 7, 8, 9, 10, 11, 12],
    } as const;
    const resumoPadraoConcluidoComPendencia: ResumoCampanhaJovemVM = {
      tituloCampanha: "Deixa em dia",
      fase: "ativa",
      janela: EXEMPLO_JANELA,
      pontos: {
        total: 65,
        consolidados: 65,
        aConsolidar: 0,
        teto: TETOS_CALCULADOS.jovem_com_avaliacao,
      },
      temEncontroAvaliavel: true,
      kitPadrao: estadoKitPadraoJovem(fatos3de3),
      kitCompleto: estadoKitCompletoJovem({
        fatos: fatos3de3,
        encontros: encontros12de16,
      }),
      esperaKitCompleto: avaliarEsperaKit({
        agora: EXEMPLO_AGORA,
        janela: EXEMPLO_JANELA,
        requisitosCumpridos: false,
        temRegularizacaoViva: true,
        pendenteDesde: new Date("2026-12-07T15:00:00-03:00"),
      }),
      progressoKitCompleto: calcularProgressoKitCompletoJovem(encontros12de16),
      autorizacaoResponsavelPendente: true,
      entrega: { status: "nao_aplicavel" },
      hrefDetalhes: "/jovem/campanha",
    };

    expect(resumoPadraoConcluidoComPendencia.kitPadrao.total).toBe(3);
    expect(resumoPadraoConcluidoComPendencia.kitPadrao.completo).toBe(true);
    expect(resumoPadraoConcluidoComPendencia.kitCompleto.completo).toBe(false);

    const htmlPadraoPendenteAssinatura = renderToStaticMarkup(
      <CardCampanhaJovem resumo={resumoPadraoConcluidoComPendencia} />
    );
    expect(htmlPadraoPendenteAssinatura).toContain(
      'data-marco-id="kit-padrao" data-marco-estado="confirmando"'
    );
    expect(htmlPadraoPendenteAssinatura).toContain("Aguarda assinatura");
    expect(htmlPadraoPendenteAssinatura).toContain(
      'data-marco-id="kit-completo" data-marco-estado="ativo"'
    );
    expect(htmlPadraoPendenteAssinatura).toContain("12 de 16 passos");
    expect(htmlPadraoPendenteAssinatura).toContain(
      "Falta a assinatura pra liberar seu kit"
    );
    expect(htmlPadraoPendenteAssinatura).toContain(
      "Passos concluídos. O envio aguarda a assinatura do responsável."
    );
    expect(htmlPadraoPendenteAssinatura).not.toContain("Desbloqueado");
    expect(htmlPadraoPendenteAssinatura.toLowerCase()).not.toContain("regulariza");
    expect(htmlPadraoPendenteAssinatura.toLowerCase()).not.toContain("mentor");
    assertSemTermosProibidos(htmlPadraoPendenteAssinatura);

    // Estado real derivado B1 (cenário 2): 3/3 passos próprios + 16/16 encontros + autorização pendente
    const encontros16de16 = {
      esperados: 17,
      numerosRealizados: [1, 2, 3, 4],
      numerosRegularizados: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
    } as const;
    const resumoCompletoConcluidoSemLiberacao: ResumoCampanhaJovemVM = {
      ...resumoPadraoConcluidoComPendencia,
      kitCompleto: estadoKitCompletoJovem({
        fatos: fatos3de3,
        encontros: encontros16de16,
      }),
      esperaKitCompleto: avaliarEsperaKit({
        agora: EXEMPLO_AGORA,
        janela: EXEMPLO_JANELA,
        requisitosCumpridos: true,
        kitCompletoEm: new Date("2026-12-06T06:00:00-03:00"),
        temRegularizacaoViva: true,
        pendenteDesde: new Date("2026-12-03T06:00:00-03:00"),
      }),
      progressoKitCompleto: calcularProgressoKitCompletoJovem(encontros16de16),
    };

    expect(resumoCompletoConcluidoSemLiberacao.kitCompleto.completo).toBe(true);

    const htmlCompletoAguardandoAssinatura = renderToStaticMarkup(
      <CardCampanhaJovem resumo={resumoCompletoConcluidoSemLiberacao} />
    );
    expect(htmlCompletoAguardandoAssinatura).not.toContain("Desbloqueado");
    expect(htmlCompletoAguardandoAssinatura).toContain(
      'data-marco-id="kit-padrao" data-marco-estado="confirmando"'
    );
    expect(htmlCompletoAguardandoAssinatura).toContain(
      'data-marco-id="kit-completo" data-marco-estado="confirmando"'
    );
    expect(htmlCompletoAguardandoAssinatura).toContain("Aguarda assinatura");
    expect(htmlCompletoAguardandoAssinatura).toContain(
      "Passos concluídos. O envio aguarda a assinatura do responsável."
    );
    expect(htmlCompletoAguardandoAssinatura.toLowerCase()).not.toContain("regulariza");
    expect(htmlCompletoAguardandoAssinatura.toLowerCase()).not.toContain("mentor");
    assertSemTermosProibidos(htmlCompletoAguardandoAssinatura);
  });

  it("usa denominador dinâmico 60 sem encontro avaliável e desbloqueia os 2 kits", () => {
    const html = renderToStaticMarkup(
      <CardCampanhaJovem resumo={EXEMPLO_JOVEM_60_CONQUISTA} />
    );
    expect(html).toContain("55 de 60 pts");
    expect(html).toContain('data-marco-id="kit-padrao" data-marco-estado="desbloqueado"');
    expect(html).toContain('data-marco-id="kit-completo" data-marco-estado="desbloqueado"');
    expect(html).toContain("Kit completo desbloqueado");
    expect(html).not.toContain("em confirmação");
    expect(html.toLowerCase()).not.toContain("regulariza");
    expect(html.toLowerCase()).not.toContain("mentor");
    assertSemTermosProibidos(html);
  });

  it("encerrada, inelegível e desligada respeitam FR-025 e desligamento", () => {
    const desligada = renderToStaticMarkup(
      <CardCampanhaJovem resumo={{ ...EXEMPLO_JOVEM_60_CONQUISTA, fase: "desligada" }} />
    );
    expect(desligada).toBe("");

    const inelegivel = renderToStaticMarkup(
      <CardCampanhaJovem resumo={{ ...EXEMPLO_JOVEM_60_CONQUISTA, fase: "inelegivel" }} />
    );
    expect(inelegivel).toContain("Esta edição não está aberta pro seu perfil.");
    expect(inelegivel).toContain("Conheça a campanha");
    expect(inelegivel).toContain("Ver campanha");
    assertSemTermosProibidos(inelegivel);

    const encerrada = renderToStaticMarkup(
      <CardCampanhaJovem resumo={EXEMPLO_JOVEM_ENCERRADA} />
    );
    expect(encerrada).toContain("Kit completo desbloqueado");
    expect(encerrada).toContain("Entregue");
    expect(encerrada).toContain("Ver conquistas");
    assertSemTermosProibidos(encerrada);
  });
});

describe("montarMarcos* — matriz crítica de estados", () => {
  it("adulto: marco do kit completo nunca contradiz a regra única de desbloqueio", () => {
    const casos = [
      { resumo: EXEMPLO_ADULTO_PENDENCIAS, esperado: "bloqueado", rotulo: "Após Kit padrão" },
      { resumo: EXEMPLO_ADULTO_PADRAO_GARANTIDO, esperado: "ativo" },
      { resumo: EXEMPLO_ADULTO_ESPERA_72H, esperado: "confirmando", rotulo: "Confirmando" },
      { resumo: EXEMPLO_ADULTO_EM_REVISAO, esperado: "confirmando", rotulo: "Em análise" },
      { resumo: EXEMPLO_ADULTO_TRAVADO, esperado: "desbloqueado", rotulo: "Desbloqueado" },
      { resumo: EXEMPLO_ADULTO_REVISAO_POS_TRAVA, esperado: "confirmando", rotulo: "Em análise" },
      { resumo: EXEMPLO_ADULTO_SEM_DUPLA, esperado: "bloqueado", rotulo: "Via coordenação" },
      { resumo: EXEMPLO_ADULTO_ENCERRADA, esperado: "desbloqueado", rotulo: "Desbloqueado" },
    ] as const;
    for (const caso of casos) {
      const { resumo, esperado } = caso;
      const rotulo = "rotulo" in caso ? caso.rotulo : undefined;
      const m = montarMarcosAdulto(resumo);
      expect(m.marcos[1].estado, `fase ${resumo.fase}`).toBe(esperado);
      if (rotulo) expect(m.marcos[1].rotuloEstado).toBe(rotulo);
      // Unificação: marco desbloqueado <=> regra única (mesma do resolver da página)
      expect(m.kitCompletoDesbloqueado).toBe(kitCompletoDesbloqueadoAdulto(resumo));
      expect(m.marcos[1].estado === "desbloqueado").toBe(m.kitCompletoDesbloqueado);
    }
  });

  it("jovem: matriz de estados dos 2 marcos com autorização como trava de liberação", () => {
    const pendente = montarMarcosJovem(EXEMPLO_JOVEM_70_PENDENTE);
    expect(pendente.marcos.map((m) => m.estado)).toEqual(["ativo", "bloqueado"]);
    const conquista = montarMarcosJovem(EXEMPLO_JOVEM_60_CONQUISTA);
    expect(conquista.marcos.map((m) => m.estado)).toEqual([
      "desbloqueado",
      "desbloqueado",
    ]);
    const encerrada = montarMarcosJovem(EXEMPLO_JOVEM_ENCERRADA);
    expect(encerrada.marcos[1].estado).toBe("desbloqueado");
    // Autorização pendente: passos concluídos viram confirmando, nunca desbloqueado
    const comAutorizacao = montarMarcosJovem({
      ...EXEMPLO_JOVEM_60_CONQUISTA,
      autorizacaoResponsavelPendente: true,
    });
    expect(comAutorizacao.marcos.map((m) => m.estado)).toEqual([
      "confirmando",
      "confirmando",
    ]);
    expect(comAutorizacao.marcos[1].rotuloEstado).toBe("Aguarda assinatura");
  });
});

describe("WizardRegularizacao (T031)", () => {
  it("mostra badge e data do agendamento real em vez de 'Sem agendamento'", () => {
    const m = montar(
      <WizardRegularizacao
        duplaId="d-1"
        duplaRotulo="Ana e Lucas"
        turmaNome="Turma 1"
        passos={[
          {
            numero: 7,
            tituloGuia: "Encontro 7",
            semanaSugerida: "2026-12-08",
            situacao: "agendado",
            agendadoPara: "2026-12-15T22:00:00.000Z",
          },
        ]}
        dataInicioCampanha="2026-12-01"
        onConfirmar={() => {}}
      />
    );

    const texto = m.alvo.textContent ?? "";
    expect(texto).toContain("Agendado");
    expect(texto).toContain("Agendado para 15/12");
    expect(texto).toContain("19:00");
    expect(texto).not.toContain("Sem agendamento");
    m.desmontar();
  });

  it("FR-032: bloqueado por anulação impede reenvio", () => {
    const m = montar(
      <WizardRegularizacao
        duplaId="d-1"
        duplaRotulo="Ana e Lucas"
        turmaNome="Turma 1"
        passos={EXEMPLO_PASSOS_REGULARIZACAO}
        dataInicioCampanha="2026-12-01"
        onConfirmar={() => {}}
        bloqueadoPorAnulacao={{
          anuladaEm: "2026-12-06T14:00:00-03:00",
          observacao: "Retomada acompanhada em plano.",
        }}
      />
    );
    expect(m.alvo.textContent).toContain("indisponível");
    expect(m.alvo.textContent).toContain("Retomada acompanhada em plano.");
    expect(m.alvo.querySelector('[role="checkbox"]')).toBeNull();
    assertSemTermosProibidos(m.alvo.textContent ?? "");
    m.desmontar();
  });

  it("separa realizados/já regularizados, atualiza contagem, alerta instrumentos (FR-018), valida e envia payload exato", async () => {
    const onConfirmar = vi.fn<(p: PayloadRegularizacao) => void>();
    const m = montar(
      <WizardRegularizacao
        duplaId="d-1"
        duplaRotulo="Fernanda e Dandara"
        turmaNome="Turma 1"
        passos={EXEMPLO_PASSOS_REGULARIZACAO}
        dataInicioCampanha="2026-12-01"
        onConfirmar={onConfirmar}
      />
    );

    // 3 elegíveis (2, 3, 4); passo 1 é realizadoFactual, passo 5 é jaRegularizado
    const checkboxes = [...m.alvo.querySelectorAll('[role="checkbox"]')];
    expect(checkboxes).toHaveLength(3);
    expect(m.alvo.textContent).toContain("3 de 3 selecionados");
    expect(m.alvo.textContent).toContain("Realizado");
    expect(m.alvo.textContent).toContain("Regularizado por resumo");
    expect(m.alvo.textContent).toContain("Roda da Vida");
    expect(m.alvo.textContent).toContain("Só o essencial para a coordenação. Evite dados sensíveis.");

    // Validação inline ao tentar avançar sem preencher resumo/combinado
    act(() => clicar(botao(m.alvo, "Revisar")));
    expect(m.alvo.querySelector('[data-wizard-etapa="1"]')).not.toBeNull();
    expect(m.alvo.textContent).toContain("Escreva um resumo antes de continuar.");
    expect(m.alvo.textContent).toContain("Informe o combinado de retomada");

    // Limpar seleção -> contagem 0 e aviso de instrumento some
    act(() => clicar(botao(m.alvo, "Limpar")));
    expect(m.alvo.textContent).toContain("0 de 3 selecionados");
    expect(m.alvo.textContent).not.toContain("Instrumentos continuam separados");

    // Selecionar passos 2 e 4 apenas
    act(() => clicar(checkboxes[0]));
    act(() => clicar(checkboxes[2]));
    expect(m.alvo.textContent).toContain("2 de 3 selecionados");
    expect(m.alvo.textContent).toContain("Roda da Vida");

    const detalhesQtd = [...m.alvo.querySelectorAll("details")].find((d) =>
      d.textContent?.includes("Informar encontros conversados (opcional)")
    )!;
    expect(detalhesQtd.open).toBe(false);
    act(() => clicar(detalhesQtd.querySelector("summary")!));

    const inputQtd = m.alvo.querySelector('input[type="number"]') as HTMLInputElement;
    const textareas = [...m.alvo.querySelectorAll("textarea")];
    act(() => {
      digitar(inputQtd, "2");
      digitar(textareas[0], "Conversamos sobre rotina e prioridades de estudo.");
      digitar(textareas[1], "Encontro presencial quinta às 19h.");
    });

    // Avançar para Etapa 2
    act(() => clicar(botao(m.alvo, "Revisar")));
    expect(m.alvo.querySelector('[data-wizard-etapa="2"]')).not.toBeNull();
    expect(m.alvo.textContent).toContain("2º e 4º");
    expect(m.alvo.textContent).toContain("não viram encontros realizados");
    expect(m.alvo.textContent).toContain("72 horas");

    // Confirmar
    await act(async () => {
      clicar(botao(m.alvo, "Confirmar regularização"));
    });
    expect(onConfirmar).toHaveBeenCalledTimes(1);
    expect(onConfirmar).toHaveBeenCalledWith({
      duplaId: "d-1",
      numerosSelecionados: [2, 4],
      quantidadeDeclarada: 2,
      resumo: "Conversamos sobre rotina e prioridades de estudo.",
      combinadoRetomada: "Encontro presencial quinta às 19h.",
    });
    assertSemTermosProibidos(m.alvo.textContent ?? "");
    m.desmontar();
  });

  it("modo demo somente leitura desabilita envio e exibe estados de feedback", () => {
    const m = montar(
      <WizardRegularizacao
        duplaId="d-1"
        duplaRotulo="Ana e Lucas"
        turmaNome="Turma 1"
        passos={EXEMPLO_PASSOS_REGULARIZACAO}
        dataInicioCampanha="2026-12-01"
        onConfirmar={() => {}}
        somenteLeituraDemo
        mensagemDemo="Na demonstração o envio fica bloqueado."
        estadoEnvio={{ status: "sucesso", mensagem: "Regularização registrada." }}
      />
    );
    const textareas = [...m.alvo.querySelectorAll("textarea")];
    act(() => {
      digitar(textareas[0], "Resumo demo.");
      digitar(textareas[1], "Combinado demo.");
    });
    act(() => clicar(botao(m.alvo, "Revisar")));

    expect(m.alvo.textContent).toContain("Na demonstração o envio fica bloqueado.");
    expect(m.alvo.textContent).toContain("Regularização registrada.");
    const btnConfirmar = botao(m.alvo, "Confirmar regularização");
    expect(btnConfirmar.disabled).toBe(true);
    assertSemTermosProibidos(m.alvo.textContent ?? "");
    m.desmontar();
  });

  it("omite ações em massa com 1 passo, formata data ISO, declara aria-required, foca erro de seleção e evita card soup na revisão", () => {
    const m = montar(
      <WizardRegularizacao
        duplaId="d-1"
        duplaRotulo="Ana Beatriz Souza"
        turmaNome="Turma T1 · 2026/2027"
        passos={[
          {
            numero: 6,
            tituloGuia: "Encontro 6",
            semanaSugerida: "2026-12-08",
            situacao: "sem_agendamento",
          },
        ]}
        dataInicioCampanha="2026-12-07"
        onConfirmar={() => {}}
      />
    );

    const texto = m.alvo.textContent ?? "";
    expect(texto).toContain("Ana Beatriz Souza · Turma 1");
    expect(texto).not.toContain("Turma T1");
    expect(texto).not.toContain("Campanha desde");
    expect(texto).toContain("Semana de 08/12");
    expect(texto).not.toContain("2026-12-08");
    expect(texto).not.toContain("Selecionar todos");
    expect(texto).not.toContain("Limpar");
    expect(texto).not.toContain("1 de 1 selecionado");

    const textareas = [...m.alvo.querySelectorAll("textarea")];
    expect(textareas).toHaveLength(2);
    for (const ta of textareas) {
      expect(ta.getAttribute("aria-required")).toBe("true");
    }

    // Desmarcar o único passo e clicar Revisar -> foco vai ao primeiro checkbox
    const checkbox = m.alvo.querySelector('[role="checkbox"]') as HTMLElement;
    act(() => clicar(checkbox));
    act(() => clicar(botao(m.alvo, "Revisar")));
    expect(document.activeElement).toBe(checkbox);
    expect(m.alvo.textContent).toContain("Selecione pelo menos um passo.");

    // Preencher e revisar -> hierarquia H1->H2 sem H3, sem card soup nem "Não informada"
    act(() => clicar(checkbox));
    act(() => {
      digitar(textareas[0], "Conversa de alinhamento.");
      digitar(textareas[1], "Retorno na quinta.");
    });
    act(() => clicar(botao(m.alvo, "Revisar")));

    const etapa2Card = m.alvo.querySelector('[data-wizard-etapa="2"]')!;
    const painelAtivo = [...etapa2Card.querySelectorAll(".animate-enter-x")].find(
      (el) => !el.hasAttribute("hidden")
    )!;
    expect(painelAtivo.querySelector("h3")).toBeNull();
    expect(painelAtivo.querySelector("h2")?.textContent).toContain("Resumo para confirmação");
    expect(painelAtivo.querySelectorAll("dl")).toHaveLength(1);
    expect(painelAtivo.textContent).toContain("6º encontro");
    expect(painelAtivo.textContent).toContain("1 passo");
    expect(painelAtivo.textContent).not.toContain("Contagem exata");
    expect(painelAtivo.textContent).not.toContain("Estimativa declarada");
    expect(painelAtivo.textContent).not.toContain("Não informada");
    assertSemTermosProibidos(m.alvo.textContent ?? "");
    m.desmontar();
  });

  it("polimento Wave A: formatarListaPassos usa 'e', rodapé secundário do wizard usa min-h-11 no mobile e trilha de marcos aplica items-stretch/320px", () => {
    expect(formatarListaPassos([])).toBe("Nenhum passo");
    expect(formatarListaPassos([2])).toBe("2º");
    expect(formatarListaPassos([2, 4])).toBe("2º e 4º");
    expect(formatarListaPassos([4, 2, 3])).toBe("2º, 3º e 4º");

    const htmlTrilha = renderToStaticMarkup(
      <TrilhaMarcosCampanha
        marcos={montarMarcosAdulto(EXEMPLO_ADULTO_PADRAO_GARANTIDO).marcos}
        selecionadoId="kit-padrao"
        onSelecionar={() => {}}
      />
    );
    expect(htmlTrilha).toContain("trilha-marcos");
    expect(htmlTrilha).toContain("trilha-marco-tile");
    expect(htmlTrilha).toContain("trilha-marco-thumb");
    expect(htmlTrilha).toContain("trilha-conector-fill");
    expect(htmlTrilha).toContain("items-stretch");
    expect(htmlTrilha).toContain("grid-rows-subgrid");
    expect(htmlTrilha).toContain("gap-x-1.5");
    expect(htmlTrilha).toContain("break-words");
    expect(htmlTrilha).toContain("self-start");
    expect(htmlTrilha).not.toContain("max-w-[107px]");
    expect(htmlTrilha).not.toContain("mt-12");

    const m = montar(
      <WizardRegularizacao
        duplaId="d-1"
        duplaRotulo="Ana e Lucas"
        turmaNome="Turma 1"
        passos={EXEMPLO_PASSOS_REGULARIZACAO}
        dataInicioCampanha="2026-12-01"
        onConfirmar={() => {}}
        onCancelarHref="/campanha"
      />
    );
    const linkCancelar = [...m.alvo.querySelectorAll("a")].find((a) =>
      a.textContent?.includes("Cancelar")
    );
    expect(linkCancelar?.className).toContain("min-h-11");
    expect(linkCancelar?.className).not.toContain("h-10");

    const btnVoltar = botao(m.alvo, "Voltar e editar");
    expect(btnVoltar.className).toContain("min-h-11");
    expect(btnVoltar.className).not.toContain("h-10");
    m.desmontar();
  });
});
