// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { montar, assentar } from "./dom";
import { JovemParaFazer } from "@/components/jovem-para-fazer";
import { ProximoEncontro } from "@/components/jovem-proximo-encontro";
import { sessaoNaJanelaOuEmBreve } from "@/lib/ciclo";
import {
  ADIAR_PENDENCIA_MS,
  ADIAR_PENDENCIA_STORAGE_KEY,
  decidirCtaPrimeiraDobra,
  filtrarPendenciasPromovidasHome,
  type PendenciaJovem,
} from "@/lib/pendencias-jovem";
import type { JovemEncontro } from "@/lib/queries-jovem";

const marcarCombinadoFeitoMock = vi.fn(async (id: string, feito: boolean) => ({ ok: true, id, feito }));
vi.mock("@/lib/actions", () => ({
  marcarCombinadoFeito: (id: string, feito: boolean) => marcarCombinadoFeitoMock(id, feito),
}));
vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/components/jovem-avaliacoes", () => ({
  AvaliarPendenteButton: ({ variant = "default" }: { variant?: "default" | "outline" }) => (
    <button type="button" data-variant={variant} className={variant === "default" ? "bg-primary" : "border-border"}>
      Avaliar
    </button>
  ),
}));
vi.mock("@/components/jovem-encontro-acoes", () => ({
  AconteceuJovem: ({ variant = "default" }: { variant?: "default" | "outline" }) => (
    <button type="button" data-variant={variant} className={variant === "default" ? "bg-primary" : "border-border"}>
      Já aconteceu
    </button>
  ),
  NaoAconteceuJovem: () => <button type="button">Não aconteceu</button>,
}));
vi.mock("@/components/jovem-agendar-dialog", () => ({
  JovemAgendarDialog: () => null,
}));
vi.mock("@/components/jovem-retroativo-dialog", () => ({
  JovemRetroativoDialog: () => null,
}));

let desmontarAtual: (() => void) | null = null;

afterEach(() => {
  desmontarAtual?.();
  desmontarAtual = null;
  window.localStorage.removeItem(ADIAR_PENDENCIA_STORAGE_KEY);
});

const baseProps = {
  encontros: {},
  pendentes: [],
  retro: { duplaId: null, numeros: [] },
  primeiroNome: "Bia",
};

describe("JovemParaFazer — empty-state na Home vs promoção (T062)", () => {
  it("exibe 'Tudo em dia por aqui.' quando o jovem tinha 0 pendências antes da promoção", () => {
    const m = montar(
      <JovemParaFazer
        {...baseProps}
        pendencias={[]}
        totalAntesPromocao={0}
      />
    );
    desmontarAtual = m.desmontar;
    expect(m.alvo.textContent).toContain("Tudo em dia por aqui.");
  });

  it("oculta a seção quando todas as pendências foram promovidas aos destaques", () => {
    const m = montar(
      <JovemParaFazer
        {...baseProps}
        pendencias={[]}
        totalAntesPromocao={2}
      />
    );
    desmontarAtual = m.desmontar;
    expect(m.alvo.innerHTML).toBe("");
    expect(m.alvo.textContent).not.toContain("Tudo em dia por aqui");
  });

  it("mantém itens restantes quando sobra pelo menos 1 pendência não promovida", () => {
    const restante: PendenciaJovem = {
      id: "chamado:ch-1",
      tipo: "chamado",
      prioridade: 50,
      titulo: "Marina respondeu seu pedido",
      destaque: true,
      acao: {
        tipo: "abrir_chamado",
        rotulo: "Ver resposta",
        href: "/jovem/perfil?c=ch-1",
        alvoId: "ch-1",
      },
    };
    const m = montar(
      <JovemParaFazer
        {...baseProps}
        pendencias={[restante]}
        totalAntesPromocao={3}
      />
    );
    desmontarAtual = m.desmontar;
    expect(m.alvo.textContent).toContain("Para fazer agora");
    expect(m.alvo.textContent).toContain("Marina respondeu seu pedido");
  });

  it("ocultarCombinados evita duplicar combinados abertos quando Meus combinados já está aberto", () => {
    const combinado: PendenciaJovem = {
      id: "combinado:c-1",
      tipo: "combinado",
      prioridade: 80,
      titulo: "Ler capítulo 3 · até 10/12",
      acao: {
        tipo: "marcar_combinado",
        rotulo: "Marcar feito",
        href: "/jovem#combinados-titulo",
        alvoId: "c-1",
      },
    };
    const m = montar(
      <JovemParaFazer
        {...baseProps}
        pendencias={[combinado]}
        totalAntesPromocao={1}
        ocultarCombinados
      />
    );
    desmontarAtual = m.desmontar;
    expect(m.alvo.innerHTML).toBe("");
  });

  it("quando um combinado entra em Para fazer agora, oferece ação direta 'Marcar feito'", async () => {
    marcarCombinadoFeitoMock.mockClear();
    const combinado: PendenciaJovem = {
      id: "combinado:c-2",
      tipo: "combinado",
      prioridade: 80,
      titulo: "Exercícios de fração · até 10/12",
      acao: {
        tipo: "marcar_combinado",
        rotulo: "Marcar feito",
        href: "/jovem#combinados-titulo",
        alvoId: "c-2",
      },
    };
    const m = montar(
      <JovemParaFazer
        {...baseProps}
        pendencias={[combinado]}
      />
    );
    desmontarAtual = m.desmontar;
    const btn = [...m.alvo.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Marcar feito"
    );
    expect(btn).toBeDefined();
    act(() => {
      btn!.click();
    });
    await assentar();
    expect(marcarCombinadoFeitoMock).toHaveBeenCalledWith("c-2", true);
  });
});

describe("Primeira dobra — exatamente 1 botão filled entre ProximoEncontro e JovemParaFazer", () => {
  const agora = new Date("2026-12-06T12:00:00-03:00");
  const baseEncontro = (dataHora: string): JovemEncontro => ({
    id: "enc-prox",
    dupla_id: "d-1",
    numero: 6,
    data_hora: dataHora,
    realizado_em: null,
    duracao_min: 60,
    status: "agendado",
    link: "https://meet.google.com/abc-defg-hij",
    motivo_reagendamento: null,
    created_by: null,
    sessao_id: null,
  });

  const termoCritico: PendenciaJovem = {
    id: "doc:termo-1",
    tipo: "termo",
    prioridade: 85,
    titulo: "Assine o termo de participação",
    destaque: true,
    acao: { tipo: "assinar", rotulo: "Assinar", href: "/assinar/tok1", alvoId: "termo-1" },
  };

  const chamadoNaoCritico: PendenciaJovem = {
    id: "chamado:ch-1",
    tipo: "chamado",
    prioridade: 50,
    titulo: "Marina respondeu seu pedido",
    destaque: true,
    acao: { tipo: "abrir_chamado", rotulo: "Ver resposta", href: "/jovem?c=ch-1#apoio", alvoId: "ch-1" },
  };

  function botoesPreenchidos(alvo: ParentNode) {
    return [...alvo.querySelectorAll("a, button")].filter((el) =>
      el.className.includes("bg-primary")
    );
  }

  it("sessão começou há 10 min + pendência crítica -> ProximoEncontro fica filled e item vira outline", () => {
    const proximo = baseEncontro(new Date(agora.getTime() - 10 * 60 * 1000).toISOString());
    const pendencias = [termoCritico];
    const cta = decidirCtaPrimeiraDobra({
      proximoTemCta: true,
      chamadaNaJanelaOu24h: sessaoNaJanelaOuEmBreve(proximo.data_hora, agora),
      pendenciasVisiveis: pendencias,
    });

    const m = montar(
      <div>
        <ProximoEncontro
          proximo={proximo}
          rotulo="6º encontro com Ricardo"
          hoje="2026-12-06"
          agora={agora}
          acaoPrincipal={cta.proximoFilled}
          agendar={null}
          linkEditavel={false}
          emCurso
          concluida={false}
          primeiroNome="Bia"
        />
        <JovemParaFazer
          {...baseProps}
          pendencias={pendencias}
          acaoPrincipal={cta.paraFazerFilled}
        />
      </div>
    );
    desmontarAtual = m.desmontar;

    const filled = botoesPreenchidos(m.alvo);
    expect(filled).toHaveLength(1);
    expect(filled[0].textContent).toContain("Entrar na chamada");

    const assinar = m.alvo.querySelector('a[href="/assinar/tok1"]')!;
    expect(assinar.className).not.toContain("bg-primary");
    expect(assinar.className).toContain("border-border");
  });

  it("sessão em <=24h + pendência crítica -> ProximoEncontro segura o filled e item vira outline", () => {
    const proximo = baseEncontro(new Date(agora.getTime() + 12 * 3600 * 1000).toISOString());
    const pendencias = [termoCritico];
    const cta = decidirCtaPrimeiraDobra({
      proximoTemCta: true,
      chamadaNaJanelaOu24h: sessaoNaJanelaOuEmBreve(proximo.data_hora, agora),
      pendenciasVisiveis: pendencias,
    });

    const m = montar(
      <div>
        <ProximoEncontro
          proximo={proximo}
          rotulo="6º encontro com Ricardo"
          hoje="2026-12-06"
          agora={agora}
          acaoPrincipal={cta.proximoFilled}
          agendar={null}
          linkEditavel={false}
          emCurso
          concluida={false}
          primeiroNome="Bia"
        />
        <JovemParaFazer
          {...baseProps}
          pendencias={pendencias}
          acaoPrincipal={cta.paraFazerFilled}
        />
      </div>
    );
    desmontarAtual = m.desmontar;

    const filled = botoesPreenchidos(m.alvo);
    expect(filled).toHaveLength(1);
    expect(filled[0].textContent).toContain("Abrir a chamada");
  });

  it("sessão em >24h + pendência crítica -> JovemParaFazer segura o filled e ProximoEncontro vira outline", () => {
    const proximo = baseEncontro(new Date(agora.getTime() + 48 * 3600 * 1000).toISOString());
    const pendencias = [termoCritico];
    const cta = decidirCtaPrimeiraDobra({
      proximoTemCta: true,
      chamadaNaJanelaOu24h: sessaoNaJanelaOuEmBreve(proximo.data_hora, agora),
      pendenciasVisiveis: pendencias,
    });

    const m = montar(
      <div>
        <ProximoEncontro
          proximo={proximo}
          rotulo="6º encontro com Ricardo"
          hoje="2026-12-06"
          agora={agora}
          acaoPrincipal={cta.proximoFilled}
          agendar={null}
          linkEditavel={false}
          emCurso
          concluida={false}
          primeiroNome="Bia"
        />
        <JovemParaFazer
          {...baseProps}
          pendencias={pendencias}
          acaoPrincipal={cta.paraFazerFilled}
        />
      </div>
    );
    desmontarAtual = m.desmontar;

    const filled = botoesPreenchidos(m.alvo);
    expect(filled).toHaveLength(1);
    expect(filled[0].textContent).toContain("Assinar");

    const chamada = m.alvo.querySelector('a[href^="https://meet.google.com"]')!;
    expect(chamada.className).not.toContain("bg-primary");
    expect(chamada.className).toContain("border-border");
  });

  it("sessão em >24h + apenas pendência não crítica -> ProximoEncontro segura o filled e item fica outline", () => {
    const proximo = baseEncontro(new Date(agora.getTime() + 48 * 3600 * 1000).toISOString());
    const pendencias = [chamadoNaoCritico];
    const cta = decidirCtaPrimeiraDobra({
      proximoTemCta: true,
      chamadaNaJanelaOu24h: sessaoNaJanelaOuEmBreve(proximo.data_hora, agora),
      pendenciasVisiveis: pendencias,
    });

    const m = montar(
      <div>
        <ProximoEncontro
          proximo={proximo}
          rotulo="6º encontro com Ricardo"
          hoje="2026-12-06"
          agora={agora}
          acaoPrincipal={cta.proximoFilled}
          agendar={null}
          linkEditavel={false}
          emCurso
          concluida={false}
          primeiroNome="Bia"
        />
        <JovemParaFazer
          {...baseProps}
          pendencias={pendencias}
          acaoPrincipal={cta.paraFazerFilled}
        />
      </div>
    );
    desmontarAtual = m.desmontar;

    const filled = botoesPreenchidos(m.alvo);
    expect(filled).toHaveLength(1);
    expect(filled[0].textContent).toContain("Abrir a chamada");
  });

  it("preserva dedup de omitirPendenciaIds e herança de destaque com ocultarCombinados", () => {
    const combinado: PendenciaJovem = {
      id: "combinado:c-1",
      tipo: "combinado",
      prioridade: 80,
      titulo: "Ler capítulo 3 · até 10/12",
      destaque: true,
      acao: { tipo: "marcar_combinado", rotulo: "Marcar feito", alvoId: "c-1" },
    };
    const avaliacao: PendenciaJovem = {
      id: "avaliacoes",
      tipo: "avaliacao",
      prioridade: 70,
      titulo: "1 encontro esperando sua avaliação",
      acao: { tipo: "avaliar", rotulo: "Avaliar", alvoId: "enc-1" },
    };
    const { pendencias } = filtrarPendenciasPromovidasHome(
      [termoCritico, combinado, avaliacao],
      ["doc:termo-1"]
    );
    expect(pendencias.map((p) => p.id)).toEqual(["combinado:c-1", "avaliacoes"]);

    const m = montar(
      <JovemParaFazer
        {...baseProps}
        pendencias={pendencias}
        pendentes={[
          { encontroId: "enc-1", numero: 1, realizado_em: "2026-12-01T19:00:00-03:00", trilha: "dpp" },
        ]}
        ocultarCombinados
        acaoPrincipal
      />
    );
    desmontarAtual = m.desmontar;
    const filled = botoesPreenchidos(m.alvo);
    expect(filled).toHaveLength(1);
    expect(filled[0].textContent).toContain("Avaliar");
  });

  it("home /jovem mantém único h1 de saudação no topo, antes dos destaques e do ProximoEncontro", () => {
    const fonte = readFileSync("src/app/(jovem)/jovem/page.tsx", "utf8");
    const h1Matches = fonte.match(/<h1\b/g) ?? [];
    expect(h1Matches).toHaveLength(1);

    const idxH1 = fonte.indexOf("<h1");
    const idxDestaquesCadastro = fonte.indexOf("<HomeDestaquesCadastro");
    const idxBanner = fonte.indexOf("<BannerCarousel");
    const idxProximo = fonte.indexOf("<ProximoEncontro");

    expect(idxH1).toBeGreaterThan(-1);
    expect(idxDestaquesCadastro).toBeGreaterThan(idxH1);
    expect(idxBanner).toBeGreaterThan(idxH1);
    expect(idxProximo).toBeGreaterThan(idxBanner);
  });

  it("risco de link <=24h editável segura único botão lima no ProximoEncontro e rebaixa JovemParaFazer", () => {
    const proximoSemLink = {
      ...baseEncontro(new Date(agora.getTime() + 6 * 3600 * 1000).toISOString()),
      link: null,
    };
    const pendencias = [termoCritico];
    const cta = decidirCtaPrimeiraDobra({
      proximoTemCta: true,
      chamadaNaJanelaOu24h: sessaoNaJanelaOuEmBreve(proximoSemLink.data_hora, agora),
      pendenciasVisiveis: pendencias,
    });

    const m = montar(
      <div>
        <ProximoEncontro
          proximo={proximoSemLink}
          rotulo="6º encontro com Ricardo"
          hoje="2026-12-06"
          agora={agora}
          acaoPrincipal={cta.proximoFilled}
          agendar={null}
          linkEditavel
          emCurso
          concluida={false}
          primeiroNome="Bia"
        />
        <JovemParaFazer
          {...baseProps}
          pendencias={pendencias}
          acaoPrincipal={cta.paraFazerFilled}
          permitirAdiar
          agoraMs={agora.getTime()}
        />
      </div>
    );
    desmontarAtual = m.desmontar;

    const filled = botoesPreenchidos(m.alvo);
    expect(filled).toHaveLength(1);
    expect(filled[0].textContent).toContain("Adicionar link da chamada");
    expect(m.alvo.textContent).toContain("Sem link da chamada ainda.");
  });

  it("Agora não em JovemParaFazer baixa destaque da avaliação por 24h neste aparelho sem esconder o item e expira após 24h", async () => {
    const t0 = agora.getTime();
    const avaliacao: PendenciaJovem = {
      id: "avaliacoes",
      tipo: "avaliacao",
      prioridade: 70,
      titulo: "6 sessões esperando sua avaliação",
      contexto: "1 min cada",
      destaque: true,
      acao: { tipo: "avaliar", rotulo: "Avaliar em sequência", alvoId: "enc-1" },
    };
    const pendentes = [
      { encontroId: "enc-1", numero: 1, realizado_em: "2026-12-01T19:00:00-03:00", trilha: "dpp" },
    ];

    const m = montar(
      <JovemParaFazer
        {...baseProps}
        pendencias={[avaliacao, chamadoNaoCritico]}
        pendentes={pendentes}
        acaoPrincipal
        permitirAdiar
        agoraMs={t0}
      />
    );
    desmontarAtual = m.desmontar;

    // Antes do adiamento: Avaliar é primário, Agora não visível com telemetria
    expect(botoesPreenchidos(m.alvo).map((b) => b.textContent?.trim())).toEqual(["Avaliar"]);
    const btnAgoraNao = [...m.alvo.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Agora não"
    );
    expect(btnAgoraNao).toBeDefined();
    expect(btnAgoraNao?.getAttribute("data-telemetry-alvo")).toBe("jovem-cta-adiar:avaliacao");
    expect(
      m.alvo.querySelector('[data-telemetry-alvo="jovem-cta-fazer:avaliacao:primario"]')
    ).not.toBeNull();

    // Clica Agora não: destaque cai para outline, item CONTINUA na lista com rótulo de aparelho
    act(() => {
      btnAgoraNao!.click();
    });
    await assentar();

    expect(botoesPreenchidos(m.alvo)).toHaveLength(0);
    expect(m.alvo.textContent).toContain("6 sessões esperando sua avaliação");
    expect(m.alvo.textContent).toContain("Destaque adiado por 24h neste aparelho");
    expect(
      m.alvo.querySelector('[data-telemetry-alvo="jovem-cta-fazer:avaliacao:secundario"]')
    ).not.toBeNull();
    expect(window.localStorage.getItem(ADIAR_PENDENCIA_STORAGE_KEY)).toContain("avaliacoes");

    // Clicar Voltar destaque restaura o botão lima
    const btnVoltar = [...m.alvo.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Voltar destaque"
    );
    expect(btnVoltar).toBeDefined();
    act(() => {
      btnVoltar!.click();
    });
    await assentar();
    expect(botoesPreenchidos(m.alvo).map((b) => b.textContent?.trim())).toEqual(["Avaliar"]);

    // Adia de novo e simula passagem exata de 24h: expira e destaque volta sozinho
    const btnAgoraNao2 = [...m.alvo.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Agora não"
    );
    act(() => {
      btnAgoraNao2!.click();
    });
    await assentar();
    m.desmontar();

    const mDepois24h = montar(
      <JovemParaFazer
        {...baseProps}
        pendencias={[avaliacao, chamadoNaoCritico]}
        pendentes={pendentes}
        acaoPrincipal
        permitirAdiar
        agoraMs={t0 + ADIAR_PENDENCIA_MS}
      />
    );
    desmontarAtual = mDepois24h.desmontar;
    expect(botoesPreenchidos(mDepois24h.alvo).map((b) => b.textContent?.trim())).toEqual([
      "Avaliar",
    ]);
    expect(mDepois24h.alvo.textContent).not.toContain("Destaque adiado por 24h neste aparelho");
  });

  it("itens críticos não adiáveis (termo) nunca exibem Agora não", () => {
    const m = montar(
      <JovemParaFazer
        {...baseProps}
        pendencias={[termoCritico]}
        acaoPrincipal
        permitirAdiar
        agoraMs={agora.getTime()}
      />
    );
    desmontarAtual = m.desmontar;

    expect(botoesPreenchidos(m.alvo).map((b) => b.textContent?.trim())).toEqual(["Assinar"]);
    const btnAgoraNao = [...m.alvo.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Agora não"
    );
    expect(btnAgoraNao).toBeUndefined();
  });
});
