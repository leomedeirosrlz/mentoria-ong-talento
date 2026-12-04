// @vitest-environment jsdom

import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CardCampanhaAdulto, CardCampanhaJovem } from "@/components/campanha/cards";
import { WizardRegularizacao } from "@/components/campanha/anistia";
import {
  EXEMPLO_ADULTO_EM_REVISAO,
  EXEMPLO_ADULTO_ENCERRADA,
  EXEMPLO_ADULTO_ESPERA_72H,
  EXEMPLO_ADULTO_INELEGIVEL,
  EXEMPLO_ADULTO_PADRAO_GARANTIDO,
  EXEMPLO_ADULTO_PENDENCIAS,
  EXEMPLO_ADULTO_REVISAO_POS_TRAVA,
  EXEMPLO_ADULTO_TRAVADO,
  EXEMPLO_JOVEM_60_CONQUISTA,
  EXEMPLO_JOVEM_70_PENDENTE,
  EXEMPLO_JOVEM_ENCERRADA,
  EXEMPLO_PASSOS_REGULARIZACAO,
} from "@/components/campanha/shared/fixtures";
import type { PayloadRegularizacao } from "@/components/campanha/shared/tipos";
import { AVISO_PRIVACIDADE_REGULARIZACAO } from "@/components/campanha/shared/formatadores";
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

  it("fase inelegivel exibe motivo calmo e link neutro", () => {
    const html = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_INELEGIVEL} />
    );
    expect(html).toContain(EXEMPLO_ADULTO_INELEGIVEL.motivoInelegivel!);
    expect(html).toContain("Ver detalhes");
    assertSemTermosProibidos(html);
  });

  it("fase ativa com pendências separa kit vs pontos, mostra a consolidar e absorvidos sem copy de espera", () => {
    const html = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_PENDENCIAS} />
    );
    expect(html).toContain("Kit padrão: 2 de 3 requisitos");
    expect(html).toContain("Falta: assinar o termo");
    expect(html).toContain("Seus pontos: 85 de");
    expect(html).toContain("+20 a consolidar");
    expect(html).toContain("Inclui: Termo de adesão");
    expect(html).not.toContain("Requisitos cumpridos · confirmação");
    expect(html).not.toContain("Em revisão pela coordenação");
    assertSemTermosProibidos(html);
  });

  it("FR-033: com regularização viva e requisitos incompletos NÃO exibe copy de espera ou revisão", () => {
    const html = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_PADRAO_GARANTIDO} />
    );
    expect(html).toContain("Kit padrão garantido");
    expect(html).toContain("Kit completo: 4 de 5 requisitos");
    expect(html).not.toContain("Requisitos cumpridos · confirmação");
    expect(html).not.toContain("Em revisão pela coordenação");
    assertSemTermosProibidos(html);
  });

  it("FR-033: em espera de 72h exibe copy exata", () => {
    const html = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_ESPERA_72H} />
    );
    expect(html).toContain("Requisitos cumpridos · confirmação em");
    assertSemTermosProibidos(html);
  });

  it("FR-033: em revisão exibe copy neutra exata sem expor motivo", () => {
    const html = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_EM_REVISAO} />
    );
    expect(html).toContain("Em revisão pela coordenação");
    assertSemTermosProibidos(html);
  });

  it("kit completo travado e revisão pós-trava (FR-031)", () => {
    const travadoHtml = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_TRAVADO} />
    );
    expect(travadoHtml).toContain("Kit completo garantido");
    expect(travadoHtml).toContain("Entrega combinada");

    const posTravaHtml = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_REVISAO_POS_TRAVA} />
    );
    expect(posTravaHtml).toContain("Em revisão operacional");
    expect(posTravaHtml).toContain("Pontos e data da conquista preservados");
    assertSemTermosProibidos(posTravaHtml);
  });

  it("FR-025: encerrada para de incentivar passos e mostra resultado e entrega", () => {
    const html = renderToStaticMarkup(
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_ENCERRADA} />
    );
    expect(html).toContain("Kit completo garantido");
    expect(html).toContain("Entregue");
    expect(html).toContain("Ver resultado");
    expect(html).not.toContain("Assinar termo");
    expect(html).not.toContain("Regularizar");
    assertSemTermosProibidos(html);
  });
});

describe("CardCampanhaJovem (T029)", () => {
  it("usa denominador dinâmico 70 e indica que autorização pendente aguarda assinatura para o kit sem travar pontos (M-4)", () => {
    expect(EXEMPLO_JOVEM_70_PENDENTE.kit.completo).toBe(false);
    const html = renderToStaticMarkup(
      <CardCampanhaJovem resumo={EXEMPLO_JOVEM_70_PENDENTE} />
    );
    expect(html).toContain("Seus pontos: 45 de 70");
    expect(html).toContain("+10 a consolidar");
    expect(html).toContain(
      "o kit fica aguardando essa assinatura, enquanto seus pontos continuam contando normalmente"
    );
    expect(html).not.toContain("não atrasa nem bloqueia seu kit");
    expect(html).not.toContain("não trava seu kit");
    expect(html).not.toContain("Kit garantido");
    expect(html.toLowerCase()).not.toContain("regulariza");
    expect(html.toLowerCase()).not.toContain("mentor");
    assertSemTermosProibidos(html);

    // mesmo com passos próprios concluídos e sem kitTravadoEm, autorização pendente segura o selo de kit garantido
    const bloqueadoPorAutorizacao = renderToStaticMarkup(
      <CardCampanhaJovem
        resumo={{
          ...EXEMPLO_JOVEM_60_CONQUISTA,
          kitTravadoEm: null,
          autorizacaoResponsavelPendente: true,
        }}
      />
    );
    expect(bloqueadoPorAutorizacao).not.toContain("Kit garantido");
    expect(bloqueadoPorAutorizacao).toContain(
      "o kit fica aguardando essa assinatura, enquanto seus pontos continuam contando normalmente"
    );
    assertSemTermosProibidos(bloqueadoPorAutorizacao);
  });

  it("usa denominador dinâmico 60 sem encontro avaliável", () => {
    const html = renderToStaticMarkup(
      <CardCampanhaJovem resumo={EXEMPLO_JOVEM_60_CONQUISTA} />
    );
    expect(html).toContain("Seus pontos: 55 de 60");
    expect(html).toContain("Kit garantido");
    expect(html.toLowerCase()).not.toContain("regulariza");
    assertSemTermosProibidos(html);
  });

  it("encerrada e desligada respeitam FR-025 e desligamento", () => {
    const desligada = renderToStaticMarkup(
      <CardCampanhaJovem resumo={{ ...EXEMPLO_JOVEM_60_CONQUISTA, fase: "desligada" }} />
    );
    expect(desligada).toBe("");

    const encerrada = renderToStaticMarkup(
      <CardCampanhaJovem resumo={EXEMPLO_JOVEM_ENCERRADA} />
    );
    expect(encerrada).toContain("Kit garantido");
    expect(encerrada).toContain("Entregue");
    expect(encerrada).toContain("Ver resultado");
    assertSemTermosProibidos(encerrada);
  });
});

describe("WizardRegularizacao (T031)", () => {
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
    expect(m.alvo.textContent).toContain("3 passos selecionados de 3 elegíveis");
    expect(m.alvo.textContent).toContain("Realizado");
    expect(m.alvo.textContent).toContain("Regularizado por resumo");
    expect(m.alvo.textContent).toContain("Roda da Vida");
    expect(m.alvo.textContent).toContain(AVISO_PRIVACIDADE_REGULARIZACAO);

    // Validação inline ao tentar avançar sem preencher resumo/combinado
    act(() => clicar(botao(m.alvo, "Revisar e confirmar")));
    expect(m.alvo.querySelector('[data-wizard-etapa="1"]')).not.toBeNull();
    expect(m.alvo.textContent).toContain("Escreva um resumo curto");
    expect(m.alvo.textContent).toContain("Informe o combinado de retomada");

    // Limpar seleção -> contagem 0 e aviso de instrumento some
    act(() => clicar(botao(m.alvo, "Limpar")));
    expect(m.alvo.textContent).toContain("0 passos selecionados de 3 elegíveis");
    expect(m.alvo.textContent).not.toContain("Instrumentos continuam devidos");

    // Selecionar passos 2 e 4 apenas
    act(() => clicar(checkboxes[0]));
    act(() => clicar(checkboxes[2]));
    expect(m.alvo.textContent).toContain("2 passos selecionados de 3 elegíveis");
    expect(m.alvo.textContent).toContain("Roda da Vida");

    const inputQtd = m.alvo.querySelector('input[type="number"]') as HTMLInputElement;
    const textareas = [...m.alvo.querySelectorAll("textarea")];
    act(() => {
      digitar(inputQtd, "2");
      digitar(textareas[0], "Conversamos sobre rotina e prioridades de estudo.");
      digitar(textareas[1], "Encontro presencial quinta às 19h.");
    });

    // Avançar para Etapa 2
    act(() => clicar(botao(m.alvo, "Revisar e confirmar")));
    expect(m.alvo.querySelector('[data-wizard-etapa="2"]')).not.toBeNull();
    expect(m.alvo.textContent).toContain("2º, 4º");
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
    act(() => clicar(botao(m.alvo, "Revisar e confirmar")));

    expect(m.alvo.textContent).toContain("Na demonstração o envio fica bloqueado.");
    expect(m.alvo.textContent).toContain("Regularização registrada.");
    const btnConfirmar = botao(m.alvo, "Confirmar regularização");
    expect(btnConfirmar.disabled).toBe(true);
    assertSemTermosProibidos(m.alvo.textContent ?? "");
    m.desmontar();
  });
});
