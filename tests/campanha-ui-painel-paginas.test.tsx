// @vitest-environment jsdom

import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COPY_KIT_EM_REVISAO,
  TETOS_CALCULADOS,
  avaliarEsperaKit,
  calcularProgressoKitCompletoJovem,
  estadoKitCompletoJovem,
  estadoKitPadraoJovem,
} from "@/lib/campanha";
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
  EXEMPLO_AGORA,
  EXEMPLO_JANELA,
  EXEMPLO_JOVEM_ENCERRADA,
  EXEMPLO_PAGINA_ADULTO,
  EXEMPLO_PAGINA_JOVEM_60,
  EXEMPLO_PAGINA_JOVEM_70,
  EXEMPLO_PAINEL_COORDENACAO,
} from "@/components/campanha/shared/fixtures";
import { clicar, digitar, montar } from "./dom";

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
  it("cobre ativa com pontos consolidados, 3 contadores SC-004, alternância 3D por marco, etapa 1 recolhível e endereço", async () => {
    const { alvo } = montarNoDom(
      <PaginaCampanhaAdulto
        dados={EXEMPLO_PAGINA_ADULTO}
        hrefVoltar="/"
        visual3dPadrao={<div data-testid="slot-3d-padrao">Viewer padrão</div>}
        visual3dCompleto={<div data-testid="slot-3d-completo">Viewer completo</div>}
      />
    );

    const text = alvo.textContent ?? "";
    expect(text).toContain("Seus pontos: 95 de 170 pts");
    expect(text).not.toContain("confirmados");
    expect(text).not.toContain("+10 em confirmação");
    expect(text).not.toContain("em confirmação");
    // Observação menor 2: só o Kit padrão está desbloqueado, então inicia em "padrao"
    expect(alvo.querySelector('[data-testid="slot-3d-padrao"]')).not.toBeNull();
    expect(alvo.querySelector('[data-testid="slot-3d-completo"]')).toBeNull();

    // Alterna seletor do Hero para Kit completo e confirma troca para slot completo
    const marcoPadrao = alvo.querySelector(
      'button[data-marco-id="kit-padrao"]'
    )!;
    const marcoCompleto = alvo.querySelector(
      'button[data-marco-id="kit-completo"]'
    )!;
    expect(marcoCompleto.getAttribute("aria-pressed")).toBe("false");
    // Regressão visual: botões nativos simétricos e conector fora dos botões
    // impedem que md:h-8 esmague o marco completo sobre a vitrine.
    expect(marcoCompleto.tagName).toBe("BUTTON");
    expect(marcoCompleto.className).not.toMatch(/\bmd:h-8\b/);
    expect(marcoPadrao.querySelector("[data-trilha-conector]")).toBeNull();
    expect(alvo.querySelector("[data-trilha-conector]")).not.toBeNull();
    act(() => clicar(marcoCompleto));
    expect(alvo.querySelector('[data-testid="slot-3d-completo"]')).not.toBeNull();
    expect(marcoCompleto.getAttribute("aria-pressed")).toBe("true");

    // Etapa 1 recolhível ("Ver itens")
    const btnVerItens = [...alvo.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Ver itens")
    )!;
    expect(btnVerItens.getAttribute("aria-expanded")).toBe("false");
    act(() => clicar(btnVerItens));
    expect(alvo.textContent).toContain("Concluir acesso e onboarding");

    // 3 contadores factuais separados (SC-004)
    const secEncontros = alvo.querySelector(
      'section[aria-labelledby="adulto-resumo-encontros"]'
    )!;
    expect(secEncontros.textContent).toContain("Realizados com registro4");
    expect(secEncontros.textContent).toContain("Por plano1");
    expect(secEncontros.textContent).toContain("Regularizados1");

    // Bloco Envio e Endereço (Spec 035)
    expect(text).toContain("Editar endereço no perfil");
    expect(alvo.querySelector('a[href="/perfil#endereco"]')).not.toBeNull();
    expect(text).not.toContain("Nenhum endereço é coletado");

    const htmlPendenteComRegularizacao = renderToStaticMarkup(
      <PaginaCampanhaAdulto
        dados={{ ...EXEMPLO_PAGINA_ADULTO, resumo: EXEMPLO_ADULTO_PENDENCIAS }}
      />
    );
    expect(htmlPendenteComRegularizacao).toContain("Assinar termo");
    expect(htmlPendenteComRegularizacao).toContain("Regularizar pendências");
    expect(htmlPendenteComRegularizacao).toContain(
      'href="/campanha/anistia/dupla-exemplo-1"'
    );

    // Zero anistia / travessão / badge técnica / copy duplicada visíveis
    expect(text).not.toContain("Mentor com dupla");
    expect(text).toContain("Até 20/12");
    expect(text.toLowerCase()).not.toContain("anistia");
    expect(text).not.toContain("—");
    expect(text).not.toContain("–");

    const htmlDetalheRedundante = renderToStaticMarkup(
      <PaginaCampanhaAdulto
        dados={{
          ...EXEMPLO_PAGINA_ADULTO,
          resumo: {
            ...EXEMPLO_ADULTO_PENDENCIAS,
            proximoPasso: {
              rotulo: "Completar o perfil",
              href: "/perfil",
              detalhe: "completar o perfil",
            },
          },
        }}
      />
    );
    expect(htmlDetalheRedundante).toContain("Completar o perfil");
    expect(htmlDetalheRedundante).not.toContain(">completar o perfil<");
    expect(htmlDetalheRedundante).toContain("<figcaption");
  });

  it("respeita FR-033 (pendente sem espera, espera_72h, em_revisao neutro), FR-031 pós-trava, encerrada FR-025, desligada e inelegível", () => {
    // 1. Pendente (sem requisitos cumpridos): ZERO copy de espera ou revisão
    const htmlPendente = renderToStaticMarkup(
      <PaginaCampanhaAdulto
        dados={{ ...EXEMPLO_PAGINA_ADULTO, resumo: EXEMPLO_ADULTO_PENDENCIAS }}
      />
    );
    expect(htmlPendente).not.toContain("Passos concluídos");
    expect(htmlPendente).not.toContain(COPY_KIT_EM_REVISAO);

    // 2. Espera 72h exata + abre diretamente no Kit completo (Observação menor 2)
    const htmlEspera = renderToStaticMarkup(
      <PaginaCampanhaAdulto
        dados={{ ...EXEMPLO_PAGINA_ADULTO, resumo: EXEMPLO_ADULTO_ESPERA_72H }}
        visual3dPadrao={<div data-testid="slot-3d-padrao">Viewer padrão</div>}
        visual3dCompleto={<div data-testid="slot-3d-completo">Viewer completo</div>}
      />
    );
    expect(htmlEspera).toContain("Passos concluídos · confirmação em 10/12");
    expect(htmlEspera).toContain("slot-3d-completo");
    expect(htmlEspera).not.toContain("slot-3d-padrao");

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
    expect(htmlEncerrada).not.toContain("–");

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
  it("exibe trilha dinâmica de 70 pontos, 2 kits com progresso da régua dinâmica, M-4, endereço do perfil e regra curta de regularizados", () => {
    const html = renderToStaticMarkup(
      <PaginaCampanhaJovem
        dados={EXEMPLO_PAGINA_JOVEM_70}
        hrefVoltar="/jovem"
        visual3d={<div data-testid="slot-3d-jovem">Viewer jovem</div>}
      />
    );

    expect(html).toContain("Seus pontos: 35 de 70 pts");
    expect(html).not.toContain("confirmados");
    expect(html).not.toContain("+10 em confirmação");
    expect(html).not.toContain("em confirmação");
    expect(html).toContain("Autorização do responsável pendente");
    expect(EXEMPLO_PAGINA_JOVEM_70.resumo.kitPadrao.completo).toBe(false);
    expect(EXEMPLO_PAGINA_JOVEM_70.resumo.kitCompleto.completo).toBe(false);
    expect(html).toContain("12 de 16 passos");
    expect(html).toContain(
      "O envio do kit depende da assinatura do responsável."
    );
    expect(html).not.toContain("não trava seu kit");
    expect(html).not.toContain("não atrasa nem bloqueia seu kit");
    expect(html).not.toContain("apenas informativo");
    expect(html).toContain("slot-3d-jovem");
    expect(html).toContain("Conta pelo envio, nunca pela nota.");
    expect(html).toContain("Editar endereço no perfil");
    expect(html).toContain('href="/jovem/perfil#endereco"');
    expect(html).not.toContain("Nenhum endereço é pedido aqui");
    expect(html).toContain("Seu caminho até os 16 passos");
    expect(html).toContain("12 de 16 passos · faltam 4");
    expect(html).toContain("4 com registro · 8 regularizados (até 12)");
    expect(html).toContain("Combinar o plano");
    expect(html).toContain('href="/jovem/agenda#plano"');
    expect(html).toContain("Como conta?");
    expect(html).not.toContain("Regularizar");
    expect(html.toLowerCase()).not.toContain("anistia");
    expect(html).not.toContain("—");
    expect(html).not.toContain("–");
  });

  it("decompõe os 16 passos, expande a explicação e não oferece regularização ao jovem", () => {
    const { alvo } = montarNoDom(
      <PaginaCampanhaJovem dados={EXEMPLO_PAGINA_JOVEM_70} />
    );

    const textoFechado = alvo.textContent ?? "";
    expect(textoFechado).toContain("Seu caminho até os 16 passos");
    expect(textoFechado).toContain("12 de 16 passos · faltam 4");
    expect(textoFechado).toContain("4 com registro · 8 regularizados (até 12)");
    expect(textoFechado).toContain(
      "Até 12 passos regularizados contam; o plano organiza a retomada e não vira passo."
    );
    expect(textoFechado).not.toContain("pelo menos 4 passos do total");

    const barra = alvo.querySelector('[aria-label*="12 de 16 passos:"]');
    expect(barra?.getAttribute("aria-label")).toBe(
      "12 de 16 passos: 4 com registro, 8 regularizados e 4 restantes"
    );

    const cta = alvo.querySelector('a[href="/jovem/agenda#plano"]');
    expect(cta?.textContent).toContain("Combinar o plano");
    expect([...alvo.querySelectorAll("a,button")].some((el) =>
      el.textContent?.trim() === "Regularizar"
    )).toBe(false);

    const botao = [...alvo.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Como conta?")
    )!;
    expect(botao.getAttribute("aria-expanded")).toBe("false");
    act(() => clicar(botao));
    expect(botao.getAttribute("aria-expanded")).toBe("true");
    const textoAberto = alvo.textContent ?? "";
    expect(textoAberto).toContain("Encontros que aconteceram e foram registrados contam.");
    expect(textoAberto).toContain("pelo menos 4 passos do total vêm de encontros registrados");
    expect(textoAberto).toContain("A regularização é feita com seu mentor ou com a equipe.");

    const progressoMinimo = calcularProgressoKitCompletoJovem({
      esperados: 17,
      numerosRealizados: [1],
      numerosRegularizados: [2],
    });
    const htmlMinimo = renderToStaticMarkup(
      <PaginaCampanhaJovem
        dados={{
          ...EXEMPLO_PAGINA_JOVEM_70,
          resumo: {
            ...EXEMPLO_PAGINA_JOVEM_70.resumo,
            progressoKitCompleto: progressoMinimo,
          },
        }}
      />
    );
    expect(htmlMinimo).toContain("2 de 16 passos · faltam 14");
    expect(htmlMinimo).toContain("1 com registro · 1 regularizado (até 12)");
    expect(htmlMinimo).toContain(
      "2 de 16 passos: 1 com registro, 1 regularizado e 14 restantes"
    );

    const htmlSemAcao = renderToStaticMarkup(
      <PaginaCampanhaJovem
        dados={{
          ...EXEMPLO_PAGINA_JOVEM_70,
          checklistKitCompleto: EXEMPLO_PAGINA_JOVEM_70.checklistKitCompleto.map(
            (item) => ({ ...item, acao: null })
          ),
        }}
      />
    );
    expect(htmlSemAcao).toContain("Seu caminho até os 16 passos");
    expect(htmlSemAcao).not.toContain('href="/jovem/agenda"');
    expect(htmlSemAcao).not.toContain('href="/jovem/agenda#plano"');
    expect(htmlSemAcao).not.toContain("/campanha/anistia/");
  });

  it("adapta trilha dinâmica de 60 pontos, recolhe etapa 1, abre no completo quando conquistado e cobre encerrada/desligada", () => {
    const { alvo } = montarNoDom(
      <PaginaCampanhaJovem
        dados={EXEMPLO_PAGINA_JOVEM_60}
        visual3dPadrao={<div data-testid="slot-3d-padrao">Viewer padrão</div>}
        visual3dCompleto={<div data-testid="slot-3d-completo">Viewer completo</div>}
      />
    );
    const text60 = alvo.textContent ?? "";
    expect(text60).toContain("Seus pontos: 55 de 60 pts");
    expect(text60).toContain("Fora do total");
    expect(text60).toContain("Desbloqueado em 06/12");
    expect(text60).toContain("16 de 16 · desbloqueado");
    expect(text60).not.toContain("Como conta?");
    expect(text60).not.toContain("Combinar o plano");
    expect(alvo.querySelector('[data-testid="slot-3d-completo"]')).not.toBeNull();
    expect(alvo.querySelector('[data-testid="slot-3d-padrao"]')).toBeNull();
    expect(text60.toLowerCase()).not.toContain("regulariz");

    const btnVerItens = [...alvo.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Ver itens")
    )!;
    expect(btnVerItens.getAttribute("aria-expanded")).toBe("false");
    act(() => clicar(btnVerItens));
    expect(alvo.textContent).toContain("Concluir seu onboarding");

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
    expect(htmlDesligada).toContain("Kit completo desbloqueado");
  });

  it("B1 + Observação menor 2: jovem com 3/3 passos próprios e autorização pendente conclui Etapa 1, abre em padrao e bloqueia apenas envio", () => {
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
    const resumoDerivado = {
      tituloCampanha: "Deixa em dia",
      fase: "ativa" as const,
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
      entrega: { status: "nao_aplicavel" as const },
      hrefDetalhes: "/jovem/campanha",
    };

    const { alvo } = montarNoDom(
      <PaginaCampanhaJovem
        dados={{
          ...EXEMPLO_PAGINA_JOVEM_70,
          resumo: resumoDerivado,
          checklistKitPadrao: EXEMPLO_PAGINA_JOVEM_70.checklistKitPadrao.map((item) => ({
            ...item,
            cumprido: true,
          })),
        }}
        visual3dPadrao={<div data-testid="slot-3d-padrao">Viewer padrão</div>}
        visual3dCompleto={<div data-testid="slot-3d-completo">Viewer completo</div>}
      />
    );

    const texto = alvo.textContent ?? "";
    expect(resumoDerivado.kitPadrao.total).toBe(3);
    expect(resumoDerivado.kitPadrao.completo).toBe(true);
    // Observação menor 2: apenas Kit padrão concluído -> abre no padrão
    expect(alvo.querySelector('[data-testid="slot-3d-padrao"]')).not.toBeNull();
    expect(alvo.querySelector('[data-testid="slot-3d-completo"]')).toBeNull();
    // B1: Etapa 1 concluída recolhível + selo no Hero + aviso no Envio do kit
    expect(texto).toContain("Aguarda assinatura");
    expect(texto).toContain(
      "Etapa 1 · Kit padrão · Passos concluídos · Aguarda assinatura"
    );
    const btnVerItens = [...alvo.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Ver itens")
    )!;
    expect(btnVerItens.getAttribute("aria-expanded")).toBe("false");
    expect(texto).toContain(
      "Aguarda assinatura do responsável para liberar o envio físico do kit."
    );
    expect(texto).toContain("12 de 16 passos · faltam 4");
    expect(texto).not.toContain("Regularizar");
    expect(texto.toLowerCase()).not.toContain("anistia");
    expect(texto).not.toContain("—");
    expect(texto).not.toContain("–");
  });
});
