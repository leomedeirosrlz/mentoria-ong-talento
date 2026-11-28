// @vitest-environment jsdom

// 1126: o card do caminho é a interface do simulador — "Enviar o plano"
// chama a action com o que o caminho pede (ritmo, fusão, grade e a
// decisão de recesso) e mostra o retorno sem sair do chat.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";

vi.mock("@/lib/actions-plano", () => ({
  combinarPlano: vi.fn(async () => ({ ok: true })),
}));
import { combinarPlano } from "@/lib/actions-plano";

import { CardPlano } from "@/components/assistente-cards";
import type { UiPlano } from "@/lib/ia/ui";
import { montar } from "./dom";

const futuro = (dias: number) =>
  new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);

const passo = (numero: number, data: string, acao: "agendar" | "travado" = "agendar") => ({
  numero,
  titulo: `Encontro ${numero}`,
  acao,
  encontro_id: null,
  data,
  data_oficial: data,
  vence_no_caminho: false,
  precondicao: null,
  aviso: null,
});

const bloco = (): UiPlano => ({
  kind: "plano",
  dupla_id: "d1",
  lado: "staff",
  mentor: "Rogério",
  mentorado: "Jhonatan",
  em_dia: false,
  data_recuperacao: futuro(47),
  data_projetada: futuro(63),
  cabem_ate_encerramento: { cabem: 12, faltam: 12 },
  encerramento: futuro(49),
  ritmo: 2,
  // diverge de propósito do caminho: a interface nunca pode mostrar a
  // simulação base enquanto envia o caminho de menor fricção
  passos: [passo(4, futuro(1))],
  pendencias: [],
  recessos_pendentes: [
    {
      ciclo_evento_id: "r1",
      titulo: "Recesso de fim de ano",
      inicio: futuro(19),
      fim: futuro(38),
    },
  ],
  grade: null,
  doc: null,
  avisos: [],
  nivel: null,
  estado: "recuperacao",
  sugestao: null,
  melhor: null,
  alternativas: [{ rotulo: "1 por dia", data: futuro(10) }],
  cenarios: [],
  caminho: {
    rotulo: "fusão em 2 pares",
    data: futuro(47),
    sessoes: 3,
    ritmo: 2,
    fusao: [
      [6, 7],
      [8, 9],
    ],
    decisao_recesso: "segue",
    exigencias: ["juntar 2 pares (6+7, 8+9)", "2 encontros por semana"],
    passos: [
      passo(5, futuro(0), "travado"),
      passo(6, futuro(7)),
      passo(7, futuro(7)),
      passo(8, futuro(14)),
    ],
    recesso: { ciclo_evento_id: "r1", usa: false },
  },
  plano: null,
});

const botao = (alvo: HTMLElement, texto: string) =>
  [...alvo.querySelectorAll("button")].find((b) =>
    b.textContent?.includes(texto)
  );

const link = (alvo: HTMLElement, texto: string) =>
  [...alvo.querySelectorAll("a")].find((a) =>
    a.textContent?.includes(texto)
  );

describe("CardPlano: propor o caminho (1126)", () => {
  beforeEach(() => vi.mocked(combinarPlano).mockClear());

  it("mostra o essencial do caminho, nunca os passos base divergentes", () => {
    const { alvo, desmontar } = montar(<CardPlano b={bloco()} />);
    const texto = alvo.textContent ?? "";
    expect(texto).toContain("Em dia a partir de");
    expect(texto).toContain("O que muda");
    expect(texto).toContain("juntar 2 pares (6+7, 8+9)");
    expect(texto).toContain("12 encontros. O ciclo encerra em");
    expect(texto).toContain("Este plano foi montado prevendo encontros no recesso");
    expect(texto).toContain("Antes de aceitar, confirmem os encontros ou escolham pausar");
    expect(texto).not.toContain("Dá para enviar assim");
    expect(botao(alvo, "Enviar o plano")).toBeTruthy();
    expect(link(alvo, "Combinar o plano na ficha")).toBeTruthy();
    // detalhe fechado: nada de passo base nem do caminho antes do clique
    expect(texto).not.toContain("Encontro 4");
    expect(texto).not.toContain("Encontro 6");
    desmontar();
  });

  it("abre os encontros do caminho sob demanda, com sessão e travado marcados", () => {
    const { alvo, desmontar } = montar(<CardPlano b={bloco()} />);
    expect(botao(alvo, "Ver os 4 encontros")).toBeTruthy();
    act(() => {
      botao(alvo, "Ver os 4 encontros")!.dispatchEvent(
        new MouseEvent("click", { bubbles: true })
      );
    });
    expect(alvo.textContent).toContain("Com encontros juntos");
    expect(alvo.textContent).toContain("já marcado");
    expect(alvo.textContent).toContain("Encontro 6");
    expect(alvo.textContent).not.toContain("Encontro 4");
    desmontar();
  });

  it("com caminho.recesso null, staff envia com a suposição de pausa explícita", () => {
    const b = bloco();
    b.caminho = { ...b.caminho!, recesso: null };
    const { alvo, desmontar } = montar(<CardPlano b={b} />);
    const texto = alvo.textContent ?? "";
    expect(texto).toContain("Este plano foi montado prevendo pausa no recesso. Antes de aceitar, confirmem a pausa ou escolham seguir se encontrando.");
    expect(botao(alvo, "Enviar o plano")).toBeTruthy();
    desmontar();
  });

  it("com caminho.recesso null, mentor não recebe promessa nem botão de envio", () => {
    const b = { ...bloco(), lado: "mentor" as const };
    b.caminho = { ...b.caminho!, recesso: null };
    const { alvo, desmontar } = montar(<CardPlano b={b} />);
    const texto = alvo.textContent ?? "";
    expect(texto).toContain("A dupla ainda não decidiu o recesso");
    expect(texto).toContain("Antes de enviar, escolham se pausam os encontros ou seguem se encontrando");
    expect(texto).not.toContain("Dá para enviar assim");
    expect(botao(alvo, "Enviar o plano")).toBeUndefined();
    expect(link(alvo, "Decidir o recesso na ficha")).toBeTruthy();
    desmontar();
  });

  it("envia com ritmo, fusão, semGrade e a decisão do recesso do caminho", async () => {
    const b = bloco();
    b.grade = { mentor: true, jovem: true, dias_comuns: 0, sem_grade: true };
    const { alvo, desmontar } = montar(<CardPlano b={b} />);
    await act(async () => {
      botao(alvo, "Enviar o plano")!.dispatchEvent(
        new MouseEvent("click", { bubbles: true })
      );
    });
    expect(combinarPlano).toHaveBeenCalledWith("d1", {
      ritmo: 2,
      semGrade: true,
      fusao: [
        [6, 7],
        [8, 9],
      ],
      decisoes: [{ cicloEventoId: "r1", usa: false }],
    });
    desmontar();
  });

  it("sucesso mantém saída persistente e move o foco para ela", async () => {
    const { alvo, desmontar } = montar(<CardPlano b={bloco()} />);
    await act(async () => {
      botao(alvo, "Enviar o plano")!.dispatchEvent(
        new MouseEvent("click", { bubbles: true })
      );
    });
    expect(alvo.textContent).toContain("Plano enviado");
    expect(alvo.textContent).toContain("uma pessoa da dupla");
    expect(alvo.textContent).not.toContain("um dos dois");
    const saida = link(alvo, "Ver o plano na ficha") as HTMLAnchorElement;
    expect(saida).toBeTruthy();
    expect(document.activeElement).toBe(saida);
    desmontar();
  });

  it("erro da action fica inline, sem perder o caminho", async () => {
    vi.mocked(combinarPlano).mockResolvedValueOnce({
      error: "A dupla precisa decidir o recesso antes.",
    });
    const { alvo, desmontar } = montar(<CardPlano b={bloco()} />);
    await act(async () => {
      botao(alvo, "Enviar o plano")!.dispatchEvent(
        new MouseEvent("click", { bubbles: true })
      );
    });
    expect(alvo.textContent).toContain("A dupla precisa decidir o recesso");
    expect(alvo.textContent).toContain("O que muda");
    desmontar();
  });

  it("dupla em dia com caminho no payload não abre o caminho nem oferece envio", () => {
    const base = bloco();
    const { alvo, desmontar } = montar(
      <CardPlano
        b={{
          ...base,
          em_dia: true,
          estado: "em_dia",
          passos: [],
          data_recuperacao: null,
          caminho: base.caminho,
        }}
      />
    );
    const texto = alvo.textContent ?? "";
    expect(texto).not.toContain("Em dia a partir de");
    expect(texto).not.toContain("O que muda");
    expect(botao(alvo, "Enviar o plano")).toBeUndefined();
    desmontar();
  });

  it("em dia sem plano não oferece link para âncora inexistente", () => {
    const base = bloco();
    const { alvo, desmontar } = montar(
      <CardPlano
        b={{
          ...base,
          em_dia: true,
          estado: "em_dia",
          passos: [],
          data_recuperacao: null,
          caminho: null,
          plano: null,
          recessos_pendentes: [],
        }}
      />
    );
    expect(link(alvo, "Combinar o plano na ficha")).toBeUndefined();
    expect(link(alvo, "Ver o plano na ficha")).toBeUndefined();
    desmontar();
  });

  it("em dia com recesso pendente leva ao bloco do recesso", () => {
    const base = bloco();
    const { alvo, desmontar } = montar(
      <CardPlano
        b={{
          ...base,
          em_dia: true,
          estado: "em_dia",
          passos: [],
          data_recuperacao: null,
          caminho: null,
          plano: null,
        }}
      />
    );
    const saida = link(alvo, "Decidir o recesso na ficha") as HTMLAnchorElement;
    expect(saida).toBeTruthy();
    expect(saida.getAttribute("href")).toContain("#recesso-dupla");
    desmontar();
  });
});
