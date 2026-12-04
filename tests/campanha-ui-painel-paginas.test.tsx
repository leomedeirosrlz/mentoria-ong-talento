// @vitest-environment jsdom

import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COPY_KIT_EM_REVISAO, COPY_PONTOS } from "@/lib/campanha";
import { PainelCoordenacao } from "@/components/campanha/painel";
import {
  PaginaCampanhaAdulto,
  PaginaCampanhaJovem,
} from "@/components/campanha/paginas";
import {
  EXEMPLO_ADULTO_EM_REVISAO,
  EXEMPLO_ADULTO_ENCERRADA,
  EXEMPLO_ADULTO_ESPERA_72H,
  EXEMPLO_ADULTO_INELEGIVEL,
  EXEMPLO_ADULTO_PENDENCIAS,
  EXEMPLO_ADULTO_REVISAO_POS_TRAVA,
  EXEMPLO_JOVEM_ENCERRADA,
  EXEMPLO_PAGINA_ADULTO,
  EXEMPLO_PAGINA_JOVEM_60,
  EXEMPLO_PAGINA_JOVEM_70,
  EXEMPLO_PAINEL_COORDENACAO,
} from "@/components/campanha/shared/fixtures";
import { clicar, digitar, esperar, montar } from "./dom";

let desmontarAtual: (() => void) | null = null;

afterEach(() => {
  desmontarAtual?.();
  desmontarAtual = null;
});

function montarNoDom(el: React.ReactElement) {
  const m = montar(el);
  desmontarAtual = m.desmontar;
  return m;
}

function clicarTecla(el: Element, key: string) {
  el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

describe("PainelCoordenacao (T037, T039, T041)", () => {
  it("alterna abas por clique e teclado (ArrowRight, End, Home) e expõe painel acessível", () => {
    const { alvo } = montarNoDom(
      <PainelCoordenacao dados={EXEMPLO_PAINEL_COORDENACAO} />
    );

    const tabs = [...alvo.querySelectorAll('[role="tab"]')];
    expect(tabs).toHaveLength(3);
    expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");

    // Teclado ArrowRight vai para Revisões 72h
    act(() => clicarTecla(tabs[0]!, "ArrowRight"));
    expect(tabs[1]?.getAttribute("aria-selected")).toBe("true");
    expect(alvo.textContent).toContain("Contestações pendentes");
    expect(alvo.textContent).toContain("Regularizações em janela de 72h");

    // Teclado End vai para Sinais de cuidado
    act(() => clicarTecla(tabs[1]!, "End"));
    expect(tabs[2]?.getAttribute("aria-selected")).toBe("true");
    expect(alvo.textContent).toContain("Nenhum sinal aplica penalidade automática");

    // Teclado Home volta para Participantes e entregas
    act(() => clicarTecla(tabs[2]!, "Home"));
    expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");

    // Clique na segunda aba
    act(() => clicar(tabs[1]!));
    expect(tabs[1]?.getAttribute("aria-selected")).toBe("true");
  });

  it("filtra e busca participantes, mantém 3 estados separados, mostra exceção auditada e evita PII", () => {
    const { alvo } = montarNoDom(
      <PainelCoordenacao dados={EXEMPLO_PAINEL_COORDENACAO} />
    );

    const textoInicial = alvo.textContent ?? "";
    expect(textoInicial).toContain("Ricardo Tavares");
    expect(textoInicial).toContain("Lucas Mendes");
    expect(textoInicial).toContain("Exceção por Marina Duarte (06/12)");
    expect(textoInicial).toContain(
      "Aguardando novo pareamento na Turma 2 com base concluída."
    );
    expect(textoInicial).toContain("6 / 10");
    // 3 estados separados (Realizado / Plano / Resumo)
    expect(textoInicial).toContain("Realizado");
    expect(textoInicial).toContain("Plano");
    expect(textoInicial).toContain("Resumo");
    // Bloqueio pós-trava visível
    expect(textoInicial).toContain(
      "Entrega bloqueada para ajuste operacional após revisão."
    );
    // T041 LGPD: zero CPF, endereço ou telefone/e-mail
    expect(textoInicial.toLowerCase()).not.toContain("cpf");
    expect(textoInicial.toLowerCase()).not.toContain("whatsapp");
    expect(textoInicial).not.toMatch(/\(\d{2}\)\s*\d{4,5}-?\d{4}/);
    expect(textoInicial).not.toContain("@");

    // Filtra por chip "Jovens"
    const chipJovens = [...alvo.querySelectorAll('button[aria-pressed]')].find((b) =>
      b.textContent?.includes("Jovens")
    )!;
    act(() => clicar(chipJovens));
    expect(alvo.textContent).toContain("Bia Souza");
    expect(alvo.textContent).not.toContain("Ricardo Tavares");

    // Volta para Todos e busca por nome sem match -> estado vazio
    const chipTodos = [...alvo.querySelectorAll('button[aria-pressed]')].find((b) =>
      b.textContent?.includes("Todos")
    )!;
    act(() => clicar(chipTodos));
    const inputBusca = alvo.querySelector('input[type="search"]') as HTMLInputElement;
    act(() => digitar(inputBusca, "NomeInexistenteXYZ"));
    expect(alvo.textContent).toContain("Nenhum participante encontrado");
  });

  it("separa contestações pendentes de regularizações em 72h, ordena por menor prazo restante e inclui requisitos pendentes", () => {
    // Reordena entrada para provar ordenação determinística (rev-janela-2 vem antes no array, mas vence depois)
    const dadosReordenados = {
      ...EXEMPLO_PAINEL_COORDENACAO,
      revisoes: [
        EXEMPLO_PAINEL_COORDENACAO.revisoes[2]!, // rev-janela-2 (10/12 20h)
        EXEMPLO_PAINEL_COORDENACAO.revisoes[0]!, // contestacao_pendente
        EXEMPLO_PAINEL_COORDENACAO.revisoes[1]!, // rev-janela-1 (09/12 01h -> vence antes!)
        EXEMPLO_PAINEL_COORDENACAO.revisoes[3]!, // anulada_procedente (histórico posTrava)
      ],
    };

    const { alvo } = montarNoDom(
      <PainelCoordenacao dados={dadosReordenados} abaInicial="revisoes" />
    );

    const secContestacoes = alvo.querySelector(
      'section[aria-labelledby="revisoes-contestacoes-titulo"]'
    )!;
    const secJanela = alvo.querySelector(
      'section[aria-labelledby="revisoes-janela-titulo"]'
    )!;

    // Separação estrutural obrigatória (FR-034)
    expect(secContestacoes.textContent).toContain("Fernanda Alves");
    expect(secContestacoes.textContent).toContain("Trava do kit pausada");
    expect(secContestacoes.textContent).not.toContain("Ricardo Tavares");

    expect(secJanela.textContent).toContain("Ricardo Tavares");
    expect(secJanela.textContent).toContain("Paulo Serra");
    expect(secJanela.textContent).not.toContain("Fernanda Alves");

    // FR-034: regularização com requisitosKitCumpridos === false aparece com badge clara
    expect(secJanela.textContent).toContain("Demais requisitos pendentes");
    expect(secJanela.textContent).toContain("Requisitos do kit cumpridos");

    // Ordenação por menor tempo restante até âncora + 72h (Ricardo 10h antes de Paulo 2d 5h)
    const itensJanela = [...secJanela.querySelectorAll("li")];
    expect(itensJanela).toHaveLength(2);
    expect(itensJanela[0]?.textContent).toContain("Ricardo Tavares");
    expect(itensJanela[0]?.textContent).toContain("Faltam 10h");
    expect(itensJanela[1]?.textContent).toContain("Paulo Serra");
    expect(itensJanela[1]?.textContent).toContain("Faltam 2d 5h");

    // Histórico com FR-031 pós-trava
    expect(alvo.textContent).toContain(
      "Anulação após trava: pontos e data preservados; entrega bloqueada para ajuste operacional."
    );
  });

  it("respeita callbacks condicionais sem botões mortos e não usa anistia ou travessão", () => {
    // Sem callbacks: zero botões operacionais de mutação
    const semCallbacks = renderToStaticMarkup(
      <PainelCoordenacao dados={EXEMPLO_PAINEL_COORDENACAO} />
    );
    expect(semCallbacks).not.toContain("Registrar entrega");
    expect(semCallbacks).not.toContain("Conceder exceção");
    expect(semCallbacks).not.toContain("Abrir contestação");
    expect(semCallbacks).not.toContain("Rejeitar contestação");
    expect(semCallbacks).not.toContain("Anular regularização");

    // Zero anistia / travessão em qualquer aba
    for (const aba of ["participantes", "revisoes", "sinais"] as const) {
      const html = renderToStaticMarkup(
        <PainelCoordenacao dados={EXEMPLO_PAINEL_COORDENACAO} abaInicial={aba} />
      );
      expect(html.toLowerCase()).not.toContain("anistia");
      expect(html).not.toContain("—");
    }

    // Com callbacks: aciona IDs corretos
    const onRegistrarEntrega = vi.fn();
    const onConcederExcecao = vi.fn();
    const { alvo } = montarNoDom(
      <PainelCoordenacao
        dados={EXEMPLO_PAINEL_COORDENACAO}
        onRegistrarEntrega={onRegistrarEntrega}
        onConcederExcecao={onConcederExcecao}
      />
    );
    const btnEntrega = [...alvo.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Registrar entrega")
    )!;
    const btnExcecao = [...alvo.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Conceder exceção")
    )!;
    act(() => clicar(btnEntrega));
    act(() => clicar(btnExcecao));
    expect(onRegistrarEntrega).toHaveBeenCalledWith("part-1");
    expect(onConcederExcecao).toHaveBeenCalledWith("part-1");

    // Callbacks nas revisões
    const onAbrirContestacao = vi.fn();
    const onRejeitarContestacao = vi.fn();
    const onAnularRegularizacao = vi.fn();
    const revisoesMount = montarNoDom(
      <PainelCoordenacao
        dados={EXEMPLO_PAINEL_COORDENACAO}
        abaInicial="revisoes"
        onAbrirContestacao={onAbrirContestacao}
        onRejeitarContestacao={onRejeitarContestacao}
        onAnularRegularizacao={onAnularRegularizacao}
      />
    );
    const btnRejeitar = [...revisoesMount.alvo.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Rejeitar contestação")
    )!;
    const btnAbrir = [...revisoesMount.alvo.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Abrir contestação")
    )!;
    const btnAnular = [...revisoesMount.alvo.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Anular regularização")
    )!;
    act(() => clicar(btnRejeitar));
    act(() => clicar(btnAbrir));
    act(() => clicar(btnAnular));
    expect(onRejeitarContestacao).toHaveBeenCalledWith("rev-contest-1");
    expect(onAbrirContestacao).toHaveBeenCalledWith("rev-janela-1");
    expect(onAnularRegularizacao).toHaveBeenCalledWith("rev-contest-1");
  });
});

describe("PaginaCampanhaAdulto (T042)", () => {
  it("cobre ativa com prévia a consolidar, 3 contadores separados, slot 3D e popover Como calculamos", async () => {
    const { alvo } = montarNoDom(
      <PaginaCampanhaAdulto
        dados={EXEMPLO_PAGINA_ADULTO}
        hrefVoltar="/"
        visual3dPadrao={<div data-testid="slot-3d-padrao">Viewer padrão</div>}
        visual3dCompleto={<div data-testid="slot-3d-completo">Viewer completo</div>}
      />
    );

    const text = alvo.textContent ?? "";
    expect(text).toContain("Seus pontos: 105 de 170");
    expect(text).toContain("95 consolidados");
    expect(text).toContain("+10 a consolidar");
    expect(alvo.querySelector('[data-testid="slot-3d-padrao"]')).not.toBeNull();
    expect(alvo.querySelector('[data-testid="slot-3d-completo"]')).not.toBeNull();

    // 3 contadores factuais separados
    const secEncontros = alvo.querySelector(
      'section[aria-labelledby="adulto-resumo-encontros"]'
    )!;
    expect(secEncontros.textContent).toContain("Realizados com registro4");
    expect(secEncontros.textContent).toContain("Resolvidos por plano1");
    expect(secEncontros.textContent).toContain("Regularizados por resumo1");

    // Popover "Como calculamos"
    const triggerPopover = [...alvo.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Como calculamos")
    )!;
    act(() => clicar(triggerPopover));
    await esperar(30);
    expect(document.body.textContent).toContain(COPY_PONTOS.comoCalculamos);
    expect(document.body.textContent).toContain(COPY_PONTOS.semBeneficioMaterial);

    // Zero anistia / travessão visíveis
    expect(text.toLowerCase()).not.toContain("anistia");
    expect(text).not.toContain("—");
  });

  it("respeita FR-033 (pendente sem espera, espera_72h, em_revisao neutro), FR-031 pós-trava, encerrada FR-025, desligada e inelegível", () => {
    // 1. Pendente (sem requisitos cumpridos): ZERO copy de espera ou revisão
    const htmlPendente = renderToStaticMarkup(
      <PaginaCampanhaAdulto
        dados={{ ...EXEMPLO_PAGINA_ADULTO, resumo: EXEMPLO_ADULTO_PENDENCIAS }}
      />
    );
    expect(htmlPendente).not.toContain("Requisitos cumpridos");
    expect(htmlPendente).not.toContain(COPY_KIT_EM_REVISAO);

    // 2. Espera 72h exata
    const htmlEspera = renderToStaticMarkup(
      <PaginaCampanhaAdulto
        dados={{ ...EXEMPLO_PAGINA_ADULTO, resumo: EXEMPLO_ADULTO_ESPERA_72H }}
      />
    );
    expect(htmlEspera).toContain("Requisitos cumpridos · confirmação em 10/12");

    // 3. Em revisão neutro (sem motivo)
    const htmlRevisao = renderToStaticMarkup(
      <PaginaCampanhaAdulto
        dados={{ ...EXEMPLO_PAGINA_ADULTO, resumo: EXEMPLO_ADULTO_EM_REVISAO }}
      />
    );
    expect(htmlRevisao).toContain(COPY_KIT_EM_REVISAO);

    // 4. Revisão pós-trava FR-031
    const htmlPosTrava = renderToStaticMarkup(
      <PaginaCampanhaAdulto
        dados={{ ...EXEMPLO_PAGINA_ADULTO, resumo: EXEMPLO_ADULTO_REVISAO_POS_TRAVA }}
      />
    );
    expect(htmlPosTrava).toContain("Revisão operacional pós-trava");
    expect(htmlPosTrava).toContain("pontos e a data do kit completo continuam preservados");

    // 5. Encerrada FR-025: mostra resultado final e entrega, ZERO links de incentivo a novos passos
    const htmlEncerrada = renderToStaticMarkup(
      <PaginaCampanhaAdulto
        dados={{ ...EXEMPLO_PAGINA_ADULTO, resumo: EXEMPLO_ADULTO_ENCERRADA }}
      />
    );
    expect(htmlEncerrada).toContain("Campanha encerrada");
    expect(htmlEncerrada).toContain("Entregue");
    expect(htmlEncerrada).not.toContain("Regularizar 2 passos");
    expect(htmlEncerrada).not.toContain("Enviar feedback");
    expect(htmlEncerrada.toLowerCase()).not.toContain("anistia");
    expect(htmlEncerrada).not.toContain("—");

    // 6. Desligada & inelegível
    const htmlDesligada = renderToStaticMarkup(
      <PaginaCampanhaAdulto
        dados={{
          ...EXEMPLO_PAGINA_ADULTO,
          resumo: { ...EXEMPLO_ADULTO_REVISAO_POS_TRAVA, fase: "desligada" },
        }}
      />
    );
    expect(htmlDesligada).toContain("Campanha pausada nesta edição");
    expect(htmlDesligada).toContain("Situação preservada");

    const htmlInelegivel = renderToStaticMarkup(
      <PaginaCampanhaAdulto
        dados={{ ...EXEMPLO_PAGINA_ADULTO, resumo: EXEMPLO_ADULTO_INELEGIVEL }}
      />
    );
    expect(htmlInelegivel).toContain(
      EXEMPLO_ADULTO_INELEGIVEL.motivoInelegivel!
    );
  });
});

describe("PaginaCampanhaJovem (T043)", () => {
  it("exibe trilha dinâmica de 70 pontos com aviso de autorização necessária para o kit sem travar pontos (M-4) e sem texto de regularização", () => {
    const html = renderToStaticMarkup(
      <PaginaCampanhaJovem
        dados={EXEMPLO_PAGINA_JOVEM_70}
        hrefVoltar="/jovem"
        visual3d={<div data-testid="slot-3d-jovem">Viewer jovem</div>}
      />
    );

    expect(html).toContain("Seus pontos: 45 de 70");
    expect(html).toContain("+10 a consolidar");
    expect(html).toContain("Autorização do responsável pendente");
    expect(EXEMPLO_PAGINA_JOVEM_70.resumo.kit.completo).toBe(false);
    expect(html).toContain(
      "Para menores de 18 anos, a liberação e o envio do kit dependem da autorização do responsável assinada."
    );
    expect(html).toContain(
      "Seus pontos e os demais passos continuam contando normalmente."
    );
    expect(html).not.toContain("não trava seu kit");
    expect(html).not.toContain("não atrasa nem bloqueia seu kit");
    expect(html).not.toContain("apenas informativo");
    expect(html).toContain("slot-3d-jovem");
    expect(html).toContain("Conta pelo envio, nunca pela nota.");
    expect(html.toLowerCase()).not.toContain("anistia");
    expect(html.toLowerCase()).not.toContain("regulariz");
    expect(html).not.toContain("—");
  });

  it("adapta trilha dinâmica de 60 pontos quando não há encontro avaliável e cobre encerrada/desligada", () => {
    const html60 = renderToStaticMarkup(
      <PaginaCampanhaJovem dados={EXEMPLO_PAGINA_JOVEM_60} />
    );
    expect(html60).toContain("Seus pontos: 55 de 60");
    expect(html60).toContain("Fora do total");
    expect(html60).toContain("saiu do seu total de 60 pontos");
    expect(html60).toContain("Kit garantido em 06/12");

    const htmlEncerrada = renderToStaticMarkup(
      <PaginaCampanhaJovem
        dados={{
          ...EXEMPLO_PAGINA_JOVEM_70,
          resumo: EXEMPLO_JOVEM_ENCERRADA,
        }}
      />
    );
    expect(htmlEncerrada).toContain("Campanha encerrada");
    expect(htmlEncerrada).toContain("Entregue");
    // FR-025: zero links para assinar termo ou fazer passos na campanha encerrada
    expect(htmlEncerrada).not.toContain("Assinar termo");
    expect(htmlEncerrada).not.toContain("Ver documentos");

    const htmlDesligada = renderToStaticMarkup(
      <PaginaCampanhaJovem
        dados={{
          ...EXEMPLO_PAGINA_JOVEM_60,
          resumo: { ...EXEMPLO_JOVEM_ENCERRADA, fase: "desligada" },
        }}
      />
    );
    expect(htmlDesligada).toContain("Campanha pausada no momento");
    expect(htmlDesligada).toContain("Kit garantido");
  });
});
