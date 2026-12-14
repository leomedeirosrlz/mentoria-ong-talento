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
import type { JovemEncontro } from "@/lib/queries-jovem";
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
});
