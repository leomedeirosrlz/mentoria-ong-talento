// @vitest-environment jsdom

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
import { montar } from "./dom";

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

  it("quando linkEditavel=true (inclusive remarcado), exibe botão secundário com PencilSimple", () => {
    const foraDaJanela = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    const { alvo, desmontar } = montar(
      <ProximoEncontro
        proximo={{ ...encontro(foraDaJanela), status: "remarcado" }}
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
    const btn = [...alvo.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Trocar link da chamada")
    );
    expect(btn).toBeDefined();
    expect(btn?.className).toContain("border-border");
    expect(btn?.className).toContain("min-h-11");
    expect(btn?.querySelector("svg")).not.toBeNull();
    desmontar();

    const semLink = montar(
      <ProximoEncontro
        proximo={{ ...encontro(foraDaJanela), link: null }}
        rotulo="6º encontro com Ricardo"
        hoje="2026-12-06"
        agendar={null}
        linkEditavel
        emCurso
        concluida={false}
        primeiroNome="Bia"
      />
    );
    const btnAdd = [...semLink.alvo.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Adicionar link da chamada")
    );
    expect(btnAdd).toBeDefined();
    expect(btnAdd?.querySelector("svg")).not.toBeNull();
    semLink.desmontar();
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
    expect(link.className).toContain("border-border");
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
    expect(btnMarcar?.className).toContain("border-border");
    comSugestao.desmontar();
  });
});
