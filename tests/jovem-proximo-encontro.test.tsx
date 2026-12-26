// @vitest-environment jsdom

import { act } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock("@/lib/actions", () => ({
  agendarEncontroJovem: vi.fn(async () => ({ ok: true })),
  conflitoEncontro: vi.fn(async () => ({ conflitos: [] })),
  salvarLinkEncontro: vi.fn(async () => ({ ok: true })),
}));

import { ProximoEncontro } from "@/components/jovem-proximo-encontro";
import { encontrosPrevistos } from "@/lib/proximo-encontro";
import type { JovemEncontro } from "@/lib/queries-jovem";
import { perfilDeEncontros } from "@/lib/sugestoes-encontro";
import { assentar, clicar, clicarItem, montar } from "./dom";

function encontro(dataHora: string): JovemEncontro {
  return {
    id: "enc-1",
    dupla_id: "dupla-1",
    numero: 6,
    data_hora: dataHora,
    realizado_em: null,
    duracao_min: 60,
    status: "agendado",
    link: "https://meet.google.com/abc-defg-hij",
    motivo_reagendamento: null,
    created_by: null,
    sessao_id: null,
  };
}

function montarProximo(dataHora: string) {
  return montar(
    <ProximoEncontro
      proximo={encontro(dataHora)}
      rotulo="6º encontro com Ricardo"
      hoje="2026-12-06"
      agendar={null}
      linkEditavel={false}
      emCurso
      concluida={false}
      primeiroNome="Bia"
    />
  );
}

function linkComTexto(alvo: ParentNode, texto: string) {
  const link = [...alvo.querySelectorAll("a")].find((a) =>
    a.textContent?.includes(texto)
  );
  expect(link, `link com texto ${texto}`).toBeDefined();
  return link as HTMLAnchorElement;
}

describe("ProximoEncontro — link externo da chamada", () => {
  it("dentro da janela, Entrar na chamada é primário e mostra indicação visual de externo", () => {
    const dentroDaJanela = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const { alvo, desmontar } = montarProximo(dentroDaJanela);
    const link = linkComTexto(alvo, "Entrar na chamada");

    expect(link.target).toBe("_blank");
    expect(link.rel).toContain("noopener");
    expect(link.className).toContain("bg-primary");
    expect(link.querySelectorAll("svg")).toHaveLength(2);
    desmontar();
  });

  it("fora da janela, Abrir a chamada segue primário e mostra indicação visual de externo", () => {
    const foraDaJanela = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    const { alvo, desmontar } = montarProximo(foraDaJanela);
    const link = linkComTexto(alvo, "Abrir a chamada");

    expect(link.target).toBe("_blank");
    expect(link.rel).toContain("noopener");
    expect(link.className).toContain("bg-primary");
    expect(link.querySelectorAll("svg")).toHaveLength(2);
    desmontar();
  });

  it("sem botão full-width de link: menu no topo direito abre EditarLinkDialog e lista Ver na agenda", async () => {
    const distante = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
    const { alvo, desmontar } = montar(
      <ProximoEncontro
        proximo={{ ...encontro(distante), status: "remarcado" }}
        rotulo="Sessão 3 com Sofia"
        sessao
        hoje="2026-12-06"
        agendar={null}
        linkEditavel
        emCurso
        concluida={false}
        primeiroNome="Bia"
      />
    );

    // Sem botão full-width solto nas ações do card
    const botaoSolto = [...alvo.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Editar link da chamada")
    );
    expect(botaoSolto).toBeUndefined();

    // Gatilho de 3 pontinhos no cabeçalho do card (mesma linha do título #proximo-titulo)
    const titulo = alvo.querySelector("#proximo-titulo");
    const gatilho = titulo?.parentElement?.querySelector<HTMLButtonElement>(
      'button[aria-label="Opções do encontro"]'
    );
    expect(gatilho).toBeDefined();
    expect(gatilho).not.toBeNull();
    expect(gatilho?.className).toContain("size-11");

    act(() => clicar(gatilho!));
    await assentar();

    const popup = document.querySelector('[data-slot="dropdown-menu-content"]');
    expect(popup).not.toBeNull();
    const itens = [...popup!.querySelectorAll('[role="menuitem"]')];
    expect(itens.map((i) => i.textContent?.trim())).toEqual([
      "Editar link da chamada",
      "Ver na agenda",
    ]);

    const itemAgenda = itens[1] as HTMLAnchorElement;
    expect(itemAgenda.getAttribute("href")).toBe("/jovem/agenda#encontro-enc-1");

    // Acionar o item de link abre o mesmo EditarLinkDialog com linkAtual preenchido
    act(() => clicarItem(itens[0]));
    await assentar();

    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain("Editar link da chamada");
    const input = dialog?.querySelector<HTMLInputElement>('input[name="link"]');
    expect(input?.value).toBe("https://meet.google.com/abc-defg-hij");
    desmontar();

    // Sem link + distante (>24h) + linkEditavel=true: "Ver na agenda" é o CTA visível e só "Adicionar link" entra no menu
    const semLink = montar(
      <ProximoEncontro
        proximo={{ ...encontro(distante), link: null }}
        rotulo="6º encontro com Ricardo"
        hoje="2026-12-06"
        agendar={null}
        linkEditavel
        emCurso
        concluida={false}
        primeiroNome="Bia"
      />
    );
    expect(
      [...semLink.alvo.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Adicionar link da chamada")
      )
    ).toBeUndefined();
    const gatilhoSemLink = semLink.alvo.querySelector<HTMLButtonElement>(
      'button[aria-label="Opções do encontro"]'
    );
    expect(gatilhoSemLink).not.toBeNull();
    act(() => clicar(gatilhoSemLink!));
    await assentar();

    const popupSemLink = document.querySelector(
      '[data-slot="dropdown-menu-content"]'
    );
    const itensSemLink = [
      ...popupSemLink!.querySelectorAll('[role="menuitem"]'),
    ];
    expect(itensSemLink.map((i) => i.textContent?.trim())).toEqual([
      "Adicionar link da chamada",
    ]);
    act(() => clicarItem(itensSemLink[0]));
    await assentar();
    const dialogAdd = document.querySelector('[role="dialog"]');
    expect(dialogAdd?.textContent).toContain("Adicionar link da chamada");
    expect(
      dialogAdd?.querySelector<HTMLInputElement>('input[name="link"]')?.value
    ).toBe("");
    semLink.desmontar();

    // Sem link + linkEditavel=false: sem ações secundárias, menu não renderiza
    const semOpcoes = montar(
      <ProximoEncontro
        proximo={{ ...encontro(distante), link: null }}
        rotulo="6º encontro com Ricardo"
        hoje="2026-12-06"
        agendar={null}
        linkEditavel={false}
        emCurso
        concluida={false}
        primeiroNome="Bia"
      />
    );
    expect(
      semOpcoes.alvo.querySelector('button[aria-label="Opções do encontro"]')
    ).toBeNull();
    semOpcoes.desmontar();
  });

  it("jornada concluída não renderiza ícone Sparkle decorativo", () => {
    const { alvo, desmontar } = montar(
      <ProximoEncontro
        proximo={null}
        rotulo={null}
        hoje="2026-12-06"
        agendar={null}
        linkEditavel={false}
        emCurso={false}
        concluida
        primeiroNome="Bia"
      />
    );
    expect(alvo.textContent).toContain("Jornada concluída");
    expect(alvo.querySelector("svg")).toBeNull();
    desmontar();
  });

  it("encontro começado há 10 min segue em encontrosPrevistos e aparece com ação Entrar na chamada", () => {
    const agora = new Date("2026-12-06T19:10:00-03:00");
    const comecouHa10Min = "2026-12-06T19:00:00-03:00";
    const futuros = encontrosPrevistos([encontro(comecouHa10Min)], agora);
    expect(futuros).toHaveLength(1);

    const { alvo, desmontar } = montar(
      <ProximoEncontro
        proximo={futuros[0]}
        rotulo="6º encontro com Ricardo"
        hoje="2026-12-06"
        agora={agora}
        agendar={null}
        linkEditavel={false}
        emCurso
        concluida={false}
        primeiroNome="Bia"
      />
    );
    const link = linkComTexto(alvo, "Entrar na chamada");
    expect(link.className).toContain("bg-primary");
    desmontar();
  });

  it("acaoPrincipal=false rebaixa Abrir a chamada e Agendar para outline sem perder o link/ação", () => {
    const em3Dias = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const comChamada = montar(
      <ProximoEncontro
        proximo={encontro(em3Dias)}
        rotulo="6º encontro com Ricardo"
        hoje="2026-12-06"
        acaoPrincipal={false}
        agendar={null}
        linkEditavel={false}
        emCurso
        concluida={false}
        primeiroNome="Bia"
      />
    );
    const link = linkComTexto(comChamada.alvo, "Abrir a chamada");
    expect(link.className).not.toContain("bg-primary");
    expect(link.className).toContain("bg-(--tecla-fundo)");
    comChamada.desmontar();

    const comSugestao = montar(
      <ProximoEncontro
        proximo={null}
        rotulo={null}
        hoje="2026-12-06"
        acaoPrincipal={false}
        agendar={{
          duplaId: "d-1",
          numero: 7,
          numeros: [7],
          comQuem: "Ricardo",
          sugestoes: {
            perfil: perfilDeEncontros([], new Date("2026-12-06T12:00:00-03:00")),
            datas: [],
            disponibilidade: null,
            janela: null,
            ocupados: [],
            principal: { data: "2026-12-08", hora: "19:00", origem: "padrao" },
            duracaoMin: 60,
            hoje: "2026-12-06",
          },
        }}
        linkEditavel={false}
        emCurso
        concluida={false}
        primeiroNome="Bia"
      />
    );
    const btnMarcar = [...comSugestao.alvo.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Marcar para")
    );
    expect(btnMarcar).toBeDefined();
    expect(btnMarcar?.className).not.toContain("bg-primary");
    expect(btnMarcar?.className).toContain("bg-(--tecla-fundo)");
    comSugestao.desmontar();
  });

  it("adapta título, copy e telemetria nos 3 níveis temporais (janela_aberta, em_breve hoje/amanhã, distante)", () => {
    const agoraManha = new Date("2026-12-06T10:00:00-03:00");

    // 1) janela_aberta antes de começar (-15 min)
    const quase = montar(
      <ProximoEncontro
        proximo={encontro("2026-12-06T10:15:00-03:00")}
        rotulo="6º encontro com Ricardo"
        hoje="2026-12-06"
        agora={agoraManha}
        agendar={null}
        linkEditavel={false}
        emCurso
        concluida={false}
        primeiroNome="Bia"
      />
    );
    expect(quase.alvo.querySelector("#proximo-titulo")?.textContent).toBe("Encontro agora");
    expect(quase.alvo.textContent).toContain("hoje, 10h15");
    expect(quase.alvo.textContent).toContain("começa em breve");
    expect(
      quase.alvo.querySelector('[data-slot="proximo-encontro-card"]')?.className
    ).toContain("border-[var(--destaque)]");
    const linkJanela = linkComTexto(quase.alvo, "Entrar na chamada");
    expect(linkJanela.getAttribute("data-telemetry-alvo")).toBe("jovem-cta-proximo:janela_aberta");
    expect(linkJanela.className).toContain("md:pointer-fine:h-10");
    quase.desmontar();

    // 2) em_breve hoje (+6h)
    const hojeMaisTarde = montar(
      <ProximoEncontro
        proximo={encontro("2026-12-06T16:00:00-03:00")}
        rotulo="6º encontro com Ricardo"
        hoje="2026-12-06"
        agora={agoraManha}
        agendar={null}
        linkEditavel={false}
        emCurso
        concluida={false}
        primeiroNome="Bia"
      />
    );
    expect(hojeMaisTarde.alvo.querySelector("#proximo-titulo")?.textContent).toBe("Encontro hoje");
    expect(hojeMaisTarde.alvo.textContent).toContain("hoje, 16h");
    expect(
      linkComTexto(hojeMaisTarde.alvo, "Abrir a chamada").getAttribute("data-telemetry-alvo")
    ).toBe("jovem-cta-proximo:em_breve");
    hojeMaisTarde.desmontar();

    // 3) em_breve amanhã (virada de dia America/Sao_Paulo: 22h -> 10h do dia seguinte)
    const agoraNoite = new Date("2026-12-06T22:00:00-03:00");
    const amanha = montar(
      <ProximoEncontro
        proximo={encontro("2026-12-07T10:00:00-03:00")}
        rotulo="Sessão 3 com Sofia"
        sessao
        hoje="2026-12-06"
        agora={agoraNoite}
        agendar={null}
        linkEditavel={false}
        emCurso
        concluida={false}
        primeiroNome="Bia"
      />
    );
    expect(amanha.alvo.querySelector("#proximo-titulo")?.textContent).toBe("Sessão amanhã");
    expect(amanha.alvo.textContent).toContain("amanhã, 10h");
    amanha.desmontar();

    // 4) distante (+72h)
    const distante = montar(
      <ProximoEncontro
        proximo={encontro("2026-12-09T10:00:00-03:00")}
        rotulo="Sessão 3 com Sofia"
        sessao
        hoje="2026-12-06"
        agora={agoraManha}
        agendar={null}
        linkEditavel={false}
        emCurso
        concluida={false}
        primeiroNome="Bia"
      />
    );
    expect(distante.alvo.querySelector("#proximo-titulo")?.textContent).toBe("Sua próxima sessão");
    expect(
      linkComTexto(distante.alvo, "Abrir a chamada").getAttribute("data-telemetry-alvo")
    ).toBe("jovem-cta-proximo:distante");
    distante.desmontar();
  });

  it("risco de link (<=24h sem link válido): sinaliza e promove Adicionar link como único CTA quando editável", async () => {
    const agora = new Date("2026-12-06T10:00:00-03:00");
    const em6h = "2026-12-06T16:00:00-03:00";

    // linkEditavel=true e link inválido ("javascript:...") tratado como sem link
    const editavel = montar(
      <ProximoEncontro
        proximo={{ ...encontro(em6h), link: "javascript:alert(1)" }}
        rotulo="6º encontro com Ricardo"
        hoje="2026-12-06"
        agora={agora}
        agendar={null}
        linkEditavel
        emCurso
        concluida={false}
        primeiroNome="Bia"
      />
    );
    expect(editavel.alvo.textContent).toContain("Sem link da chamada ainda.");
    const btnAdicionar = [...editavel.alvo.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Adicionar link da chamada")
    );
    expect(btnAdicionar).toBeDefined();
    expect(btnAdicionar?.className).toContain("bg-primary");
    expect(btnAdicionar?.getAttribute("data-telemetry-alvo")).toBe(
      "jovem-cta-proximo:sem_link_urgente"
    );

    // No menu ⋮ fica apenas "Ver na agenda" (sem duplicar "Adicionar link")
    const gatilho = editavel.alvo.querySelector<HTMLButtonElement>(
      'button[aria-label="Opções do encontro"]'
    );
    expect(gatilho).not.toBeNull();
    act(() => clicar(gatilho!));
    await assentar();
    const popup = document.querySelector('[data-slot="dropdown-menu-content"]');
    const itens = [...popup!.querySelectorAll('[role="menuitem"]')];
    expect(itens.map((i) => i.textContent?.trim())).toEqual(["Ver na agenda"]);

    // Clicar no CTA promovido abre o mesmo EditarLinkDialog
    act(() => clicar(btnAdicionar!));
    await assentar();
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain("Adicionar link da chamada");
    editavel.desmontar();

    // linkEditavel=false: exibe o aviso e mantém "Ver na agenda" sem prometer edição
    const naoEditavel = montar(
      <ProximoEncontro
        proximo={{ ...encontro(em6h), link: null }}
        rotulo="6º encontro com Ricardo"
        hoje="2026-12-06"
        agora={agora}
        agendar={null}
        linkEditavel={false}
        emCurso
        concluida={false}
        primeiroNome="Bia"
      />
    );
    expect(naoEditavel.alvo.textContent).toContain("Sem link da chamada ainda.");
    expect(
      [...naoEditavel.alvo.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Adicionar link da chamada")
      )
    ).toBeUndefined();
    linkComTexto(naoEditavel.alvo, "Ver na agenda");
    naoEditavel.desmontar();
  });
});
