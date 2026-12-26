// @vitest-environment jsdom

// 025 FR-006 — com combinado valendo (planoVivo) o "Para ficar em dia"
// vira faixa: a projeção que o combinado já carrega (headline feliz,
// quadrados, passos, avisos) não monta; ficam os alertas que o combinado
// não tem, as pendências exclusivas e a saída "Ver o combinado". As
// âncoras #plano-em-dia e #recesso-dupla seguem vivas.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock("@/lib/actions-plano", () => ({
  combinarPlano: vi.fn(async () => ({ ok: true })),
  salvarDisponibilidadePlano: vi.fn(async () => ({ ok: true })),
  simularPlano: vi.fn(async () => ({ error: "não usado no teste" })),
}));
vi.mock("@/lib/actions", () => ({
  disponibilidadesDaDupla: vi.fn(async () => ({
    mentor: null,
    jovem: null,
    jovemNome: null,
  })),
}));
vi.mock("@/lib/actions-recesso", () => ({
  declararRecesso: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/actions-chamados", () => ({
  abrirChamado: vi.fn(async () => ({ ok: true })),
}));

import { PlanoEmDiaCard } from "@/components/plano-em-dia-card";
import { CombinarPlano } from "@/components/combinar-plano";
import {
  combinarPlano,
  simularPlano,
  type SimulacaoPlano,
} from "@/lib/actions-plano";
import type { RecessoDaFicha } from "@/components/recesso-dupla-card";
import type { PassoPlano, PlanoAplicavel } from "@/lib/plano-em-dia";
import type { Dupla } from "@/lib/types";
import { assentar, botao, clicar, digitar, esperar, montar } from "./dom";

const PASSO: PassoPlano = {
  numero: 5,
  acao: "agendar",
  encontroId: null,
  data: "2026-11-28",
  dataOficial: "2026-11-24",
  titulo: "Escuta ativa",
  fase: null,
  marco: false,
};

const plano = (over: Partial<PlanoAplicavel> = {}): PlanoAplicavel => ({
  aplicavel: true,
  emDia: false,
  estado: "recuperacao",
  pendenciasRegistro: [],
  passos: [PASSO],
  ritmo: 2,
  dataRecuperacao: "2026-12-10",
  dataProjetada: "2026-12-10",
  encerramento: "2027-01-15",
  cabemAteEncerramento: null,
  praticaFlex: null,
  nivel: "semana_dupla",
  sugestao: "Dois encontros por semana recuperam o ritmo.",
  alternativaRitmo: null,
  alternativaRecesso: null,
  recessosPendentes: [],
  avisos: ["O 5º encontro vence no caminho."],
  ...over,
});

const dupla = (over: Partial<Dupla> = {}): Dupla =>
  ({
    id: "d-1",
    turma: "T1",
    cronograma_id: "c-1",
    status: "ativa",
    iniciada_em: "2026-09-01",
    trilha: "dpp",
    demanda: null,
    solicitacao_id: null,
    mentor: { id: "m-1" },
    mentorado: { id: "j-1" },
    supervisor: null,
    encontros: [],
    encaminhamentos: [],
    ...over,
  }) as Dupla;

const RECESSO: RecessoDaFicha = {
  cicloEventoId: "ce-1",
  titulo: "Recesso de fim de ano",
  inicio: "2026-12-22",
  fim: "2027-01-04",
  usa: null,
  declaradoEm: null,
  autorNome: null,
};

const link = (alvo: ParentNode, texto: string) =>
  [...alvo.querySelectorAll("a")].find((a) =>
    a.textContent?.trim().includes(texto)
  );

describe("faixa com plano vivo (FR-006)", () => {
  it("projeção que o combinado já carrega não monta; exclusivos e âncoras ficam", () => {
    const { alvo, desmontar } = montar(
      <PlanoEmDiaCard
        plano={plano({
          pendenciasRegistro: [
            {
              numero: 4,
              encontroId: "e-4",
              estado: "pendente_registro",
              dataHora: null,
            },
          ],
          recessosPendentes: [
            {
              cicloEventoId: "ce-1",
              titulo: "Recesso de fim de ano",
              inicio: "2026-12-22",
              fim: "2027-01-04",
            },
          ],
        })}
        dupla={dupla()}
        souMentor
        planoVivo
        recessos={[RECESSO]}
      />
    );

    // suprimido: headline feliz, passos, avisos
    expect(alvo.textContent).not.toContain("Em dia a partir de");
    expect(alvo.querySelector("ol")).toBeNull();
    expect(alvo.textContent).not.toContain("vence no caminho");
    // o gatilho "Combinar o plano" some — a saída é "Ver o plano"
    // ("Combinar o plano" segue no texto de ajuda do recesso: é a superfície)
    expect(
      [...alvo.querySelectorAll("button")].some((b) =>
        b.textContent?.includes("Combinar o plano")
      )
    ).toBe(false);

    // mantido: header, exclusivos, a resposta do recesso e o CTA pra ficha
    expect(alvo.textContent).toContain("Para ficar em dia");
    expect(alvo.textContent).toContain("Antes, registre o que já passou");
    // mesmo destino do botão de mesmo nome no topo da ficha
    expect(link(alvo, "Registrar 4º encontro")?.getAttribute("href")).toMatch(
      /^\/duplas\/d-1\/registrar\//
    );
    // com plano valendo não há "Combinar": o recesso se responde aqui
    expect(
      botao(alvo, "Vamos pausar os encontros").disabled
    ).toBe(false);
    expect(alvo.textContent).toContain("Recesso no caminho");
    expect(link(alvo, "Ver o plano")?.getAttribute("href")).toBe(
      "/duplas/d-1#acordos"
    );

    // âncoras vivas na faixa: root #plano-em-dia + bloco #recesso-dupla
    const secao = alvo.querySelector("#plano-em-dia");
    expect(secao?.getAttribute("aria-labelledby")).toBe("plano-em-dia-titulo");
    expect(alvo.querySelector("#plano-em-dia-titulo")?.textContent).toBe(
      "Para ficar em dia"
    );
    expect(alvo.querySelector("#recesso-dupla")).not.toBeNull();
    desmontar();
  });

  it("estado conversa segue na faixa: alerta, sugestão e falar com a coordenação", () => {
    const { alvo, desmontar } = montar(
      <PlanoEmDiaCard
        plano={plano({
          estado: "conversa",
          dataRecuperacao: null,
          dataProjetada: "2027-03-01",
          cabemAteEncerramento: { cabem: 3, faltam: 5 },
          sugestao: "Vale conversar com a coordenação sobre os caminhos.",
        })}
        dupla={dupla()}
        souMentor
        planoVivo
      />
    );
    expect(alvo.textContent).toContain("Nem com 1 encontro por dia fecha");
    expect(alvo.textContent).toContain("Cabem 3 dos 5 encontros");
    expect(alvo.textContent).toContain("Pedir apoio");
    expect(link(alvo, "Ver o plano")).toBeDefined();
    desmontar();
  });

  it("com caminho viável, abre pela data do caminho em vez da coordenação (1126)", () => {
    const { alvo, desmontar } = montar(
      <PlanoEmDiaCard
        plano={plano({
          estado: "conversa",
          dataRecuperacao: null,
          dataProjetada: "2027-01-29",
          cabemAteEncerramento: { cabem: 11, faltam: 12 },
          sugestao: "O caminho é conversar com a coordenação sobre os caminhos.",
        })}
        dupla={dupla()}
        souMentor
        planoVivo
        melhor={{
          rotulo: "seguindo no recesso e juntando 3 pares de encontros",
          data: "2026-12-28",
          sessoes: 6,
          decisaoRecesso: "segue",
          fusao: [[6, 7]],
        }}
      />
    );
    expect(alvo.textContent).toContain("Em dia a partir de");
    expect(alvo.textContent).toContain(
      "Seguindo no recesso e juntando 3 pares de encontros"
    );
    expect(alvo.textContent).toContain("Encontros no recesso");
    expect(alvo.textContent).not.toContain("Nem com 1 encontro por dia fecha");
    expect(alvo.textContent).not.toContain("conversar com a coordenação");
    desmontar();
  });

  it("'não fecha' segue na faixa — alerta que o combinado não carrega", () => {
    const { alvo, desmontar } = montar(
      <PlanoEmDiaCard
        plano={plano({
          dataRecuperacao: null,
          alternativaRitmo: { ritmo: 7, data: "2027-01-10" },
        })}
        dupla={dupla()}
        souMentor
        planoVivo
      />
    );
    expect(alvo.textContent).toContain("Não fecha até o encerramento");
    expect(alvo.textContent).toContain("ficariam em dia");
    desmontar();
  });

  it("na proposta o recesso se responde no card do plano, não aqui", () => {
    const { alvo, desmontar } = montar(
      <PlanoEmDiaCard
        plano={plano()}
        dupla={dupla({
          planos: [{ status: "proposto" }] as Dupla["planos"],
        })}
        souMentor
        planoVivo
        recessos={[RECESSO]}
      />
    );
    // nada a alertar: o card do plano pergunta, aqui sobra só a âncora
    expect(alvo.textContent).toBe("");
    expect(alvo.querySelector("#plano-em-dia")).not.toBeNull();
    desmontar();
  });

  it("staff lê a pendência como acompanhamento: dá pra propor com suposição", () => {
    const { alvo, desmontar } = montar(
      <PlanoEmDiaCard
        plano={plano({
          recessosPendentes: [
            {
              cicloEventoId: "ce-1",
              titulo: "Recesso de fim de ano",
              inicio: "2026-12-22",
              fim: "2027-01-04",
            },
          ],
        })}
        dupla={dupla()}
        souMentor={false}
        souStaff
        planoVivo
      />
    );
    // a contagem fica como acompanhamento, mas a suposição destrava a
    // proposta: pausa no recesso e a dupla confirma ou troca no aceite
    expect(alvo.textContent).toContain("Falta a dupla decidir o recesso");
    expect(alvo.textContent).toContain(
      "Este plano foi montado prevendo pausa no recesso. Antes de aceitar, confirmem a pausa ou escolham seguir se encontrando."
    );
    expect(alvo.textContent).not.toContain("pra fechar a proposta");
    desmontar();
  });
});

describe("card completo (sem combinado vivo)", () => {
  it("projeção inteira monta: headline feliz, próximo passo e avisos", () => {
    const { alvo, desmontar } = montar(
      <PlanoEmDiaCard
        plano={plano()}
        dupla={dupla()}
        souMentor
        recessos={[RECESSO]}
      />
    );
    expect(alvo.textContent).toContain("Em dia a partir de");
    expect(alvo.textContent).toContain("1 encontro pra repor");
    // a jornada já está no topo da ficha: o card não repete a régua
    expect(alvo.querySelector('[role="img"]')).toBeNull();
    expect(alvo.querySelectorAll("ol li").length).toBe(1);
    expect(alvo.textContent).toContain("vence no caminho");
    expect(alvo.textContent).toContain("Combinar o plano");
    // a decisão de recesso lê o efeito, não o mecanismo (025, US1)
    expect(alvo.textContent).toContain(
      "se pausam os encontros ou seguem se encontrando"
    );
    expect(alvo.textContent).not.toContain("se param ou seguem");
    desmontar();
  });

  it("a lista usa os passos do caminho de menor fricção", () => {
    const passoCaminho = (numero: number): PassoPlano => ({
      ...PASSO,
      numero,
      titulo: `Passo do caminho ${numero}`,
      data: "2026-12-01",
    });
    const { alvo, desmontar } = montar(
      <PlanoEmDiaCard
        plano={plano()}
        dupla={dupla()}
        souMentor
        melhor={{
          rotulo: "juntando encontros",
          data: "2026-12-10",
          sessoes: 2,
          decisaoRecesso: null,
          fusao: [[6, 7]],
          passos: [passoCaminho(6), passoCaminho(7)],
        }}
      />
    );
    expect(alvo.textContent).toContain("Passo do caminho 6");
    expect(alvo.textContent).toContain("Passo do caminho 7");
    expect(alvo.textContent).not.toContain("Escuta ativa");
    // o próximo fica à vista, o resto a um toque
    expect(alvo.querySelector("details summary")?.textContent).toContain(
      "Ver a outra data"
    );
    expect(alvo.querySelectorAll("details ol li").length).toBe(1);
    desmontar();
  });

  it("aviso repetido aparece uma vez, acima das datas", () => {
    const aviso = "Depois de um encontro com tarefa prática, há uma semana.";
    const { alvo, desmontar } = montar(
      <PlanoEmDiaCard
        plano={plano({
          passos: [5, 6, 7].map((numero) => ({ ...PASSO, numero, aviso })),
        })}
        dupla={dupla()}
        souMentor
      />
    );
    expect(alvo.textContent?.split(aviso).length).toBe(2);
    desmontar();
  });
});

// 0245 — staff propõe mesmo sem a resposta da dupla: a suposição de
// pausa viaja no escopo e ela confirma ou troca no aceite. O wizard lê
// isso como aviso calmo no passo do recesso e antes do envio — pra
// dupla a decisão continua prévia e o gesto segue travado.
const SIM_STAFF: SimulacaoPlano = {
  ok: true,
  lado: "staff",
  plano: plano({
    recessosPendentes: [
      {
        cicloEventoId: "ce-1",
        titulo: "Recesso de fim de ano",
        inicio: "2026-12-22",
        fim: "2027-01-04",
      },
    ],
  }),
  recessos: [
    {
      cicloEventoId: "ce-1",
      titulo: "Recesso de fim de ano",
      inicio: "2026-12-22",
      fim: "2027-01-04",
      usa: null,
    },
  ],
  grade: { mentor: true, jovem: true, diasComuns: 3 },
  planoVivo: null,
};

const folha = () => {
  const superficies = [
    ...document.querySelectorAll(
      '[data-slot="sheet-content"], [data-slot="dialog-content"], [role="dialog"]'
    ),
  ];
  return (superficies.at(-1) ?? document.body) as HTMLElement;
};

const respondeERitmo = async () => {
  // a superfície abre pedindo a simulação; o ritmo re-simula com a
  // resposta — a mesma fixture serve pras duas chamadas
  await assentar();
  await esperar(240);
  const ritmo = folha().querySelector<HTMLInputElement>(
    'input[name="ritmo"][value="1"]'
  );
  expect(ritmo).not.toBeNull();
  act(() => clicar(ritmo!));
  await assentar();
  act(() => clicar(botao(folha(), "Avançar")));
  await assentar();
};

describe("wizard staff com recesso pendente (0245)", () => {
  beforeEach(() => {
    vi.mocked(simularPlano).mockResolvedValue(SIM_STAFF);
    vi.mocked(combinarPlano).mockClear();
  });

  it("a suposição avisa em vez de travar: Avançar e Combinar habilitados", async () => {
    const { desmontar } = montar(
      <CombinarPlano duplaId="d-1" lado="staff" defaultOpen />
    );
    await respondeERitmo();

    const texto = folha().textContent ?? "";
    expect(texto).toContain("A dupla ainda não decidiu o recesso");
    expect(texto).toContain("Este plano foi montado prevendo pausa no recesso. Antes de aceitar, confirmem a pausa ou escolham seguir se encontrando.");
    // staff pula a etapa interativa do recesso: depois do ritmo cai direto na revisão
    expect(texto).toContain("Pergunta 2 de 2");
    const combinar = botao(folha(), "Propor plano");
    expect(combinar.disabled).toBe(false);
    act(() => clicar(combinar));
    await assentar();
    expect(combinarPlano).toHaveBeenCalledWith("d-1", {
      ritmo: 1,
      decisoes: [],
      semGrade: undefined,
      fusao: undefined,
    });
    desmontar();
  });

  it("recesso que a dupla decidiu seguir viaja junto na suposição", async () => {
    vi.mocked(simularPlano).mockResolvedValue({
      ...SIM_STAFF,
      recessos: [
        ...SIM_STAFF.recessos,
        {
          cicloEventoId: "ce-2",
          titulo: "Carnaval",
          inicio: "2027-02-15",
          fim: "2027-02-17",
          usa: false,
        },
      ],
    });
    const { desmontar } = montar(
      <CombinarPlano duplaId="d-1" lado="staff" defaultOpen />
    );
    await respondeERitmo();

    const texto = folha().textContent ?? "";
    expect(texto).toContain("Este plano foi montado prevendo pausa no recesso");
    expect(texto).toContain("Pergunta 2 de 2");
    expect(botao(folha(), "Propor plano").disabled).toBe(false);
    desmontar();
  });

  it("pra dupla a decisão continua prévia: o gesto segue travado", async () => {
    vi.mocked(simularPlano).mockResolvedValue({
      ...SIM_STAFF,
      lado: "mentor",
    });
    const { desmontar } = montar(
      <CombinarPlano duplaId="d-1" lado="mentor" defaultOpen />
    );
    await respondeERitmo();

    const texto = folha().textContent ?? "";
    expect(texto).not.toContain("Dá para enviar assim");
    expect(botao(folha(), "Avançar").disabled).toBe(true);
    desmontar();
  });
});

// O "Outro" ritmo simula com debounce de 300ms. Responder o recesso
// antes do timer disparar fazia o timer chegar depois com as respostas
// do render em que foi armado (recesso ainda pendente) e ganhar a
// corrida: a prévia voltava pra pausa e o "Combinar" travava. A
// simulação que vale é sempre a da última resposta.
describe("wizard: ritmo digitado não atropela a resposta seguinte", () => {
  beforeEach(() => {
    vi.mocked(simularPlano).mockReset();
    vi.mocked(simularPlano).mockResolvedValue({ ...SIM_STAFF, lado: "mentor" });
  });

  it("responder o recesso logo depois de digitar o ritmo mantém a resposta na prévia", async () => {
    const { desmontar } = montar(
      <CombinarPlano duplaId="d-1" lado="mentor" defaultOpen />
    );
    await assentar();
    await esperar(240);
    const outro = folha().querySelector<HTMLInputElement>(
      'input[name="ritmo"][value="outro"]'
    );
    expect(outro).not.toBeNull();
    act(() => clicar(outro!));
    await assentar();
    const campo = folha().querySelector<HTMLInputElement>(
      'input[aria-label="Outro número de encontros por semana"]'
    );
    expect(campo).not.toBeNull();
    act(() => digitar(campo!, "7"));
    await assentar();
    act(() => clicar(botao(folha(), "Avançar")));
    await assentar();
    const seguir = folha().querySelector<HTMLInputElement>(
      'input[name="recesso-ce-1"][value="seguem"]'
    );
    expect(seguir).not.toBeNull();
    act(() => clicar(seguir!));
    await assentar();
    // passa da janela do debounce: um timer velho dispararia aqui
    await esperar(400);
    const ultima = vi.mocked(simularPlano).mock.calls.at(-1);
    expect(ultima?.[1]).toMatchObject({
      ritmo: 7,
      decisoes: [{ cicloEventoId: "ce-1", usa: false }],
    });
    desmontar();
  });
});

// o recesso respondido não é mais pendente e ainda não foi gravado: a
// simulação seguinte volta sem ele, e a pergunta não pode sumir
describe("wizard: recesso respondido continua na tela", () => {
  it("segue no passo e no resumo depois da resposta", async () => {
    const pendente = { ...SIM_STAFF, lado: "mentor" as const };
    vi.mocked(simularPlano).mockReset();
    vi.mocked(simularPlano).mockImplementation(async (_id, input) =>
      input?.decisoes?.length
        ? {
            ...pendente,
            recessos: pendente.recessos.map((r) => ({ ...r, usa: true })),
          }
        : pendente
    );
    const { desmontar } = montar(
      <CombinarPlano duplaId="d-1" lado="mentor" defaultOpen />
    );
    await respondeERitmo();
    act(() =>
      clicar(
        folha().querySelector<HTMLInputElement>(
          'input[name="recesso-ce-1"][value="usa"]'
        )!
      )
    );
    await assentar();
    expect(
      folha().querySelector('input[name="recesso-ce-1"][value="usa"]')
    ).not.toBeNull();
    act(() => clicar(botao(folha(), "Avançar")));
    await assentar();
    expect(folha().textContent).toContain("vão pausar os encontros");
    desmontar();
  });
});

describe("plano valendo e nada a alertar", () => {
  it("não repete o card do plano: sobra só o recesso, com a âncora", () => {
    const { alvo, desmontar } = montar(
      <PlanoEmDiaCard
        plano={plano()}
        dupla={dupla()}
        souMentor
        planoVivo
        recessos={[RECESSO]}
      />
    );
    expect(alvo.textContent).not.toContain("Para ficar em dia");
    expect(alvo.querySelector("#plano-em-dia")).not.toBeNull();
    expect(alvo.querySelector("#recesso-dupla")).not.toBeNull();
    expect(botao(alvo, "Vamos pausar os encontros")).toBeDefined();
    desmontar();
  });
});

// juntar pode zerar o atraso na conta e a simulação responder "em dia":
// vale também quando a junção já tinha sido aceita e outra resposta muda
describe("wizard: junção que vira 'em dia' não fecha o passo a passo", () => {
  it("desmarca, avisa e segue nas perguntas", async () => {
    const sim = {
      ...SIM_STAFF,
      lado: "mentor" as const,
      recessos: [],
      plano: plano({
        passos: [5, 6].map((numero) => ({ ...PASSO, numero })),
      }),
    };
    vi.mocked(simularPlano).mockReset();
    vi.mocked(simularPlano).mockImplementation(async (_id, input) =>
      input?.fusao?.length && input.ritmo === 3
        ? { ...sim, plano: plano({ emDia: true, passos: [] }) }
        : sim
    );
    const { desmontar } = montar(
      <CombinarPlano duplaId="d-1" lado="mentor" defaultOpen />
    );
    await respondeERitmo();
    act(() => clicar(folha().querySelector('[role="checkbox"]')!));
    await assentar();
    act(() =>
      clicar(folha().querySelector('input[name="ritmo"][value="3"]')!)
    );
    await assentar();
    await assentar();
    expect(folha().textContent).not.toContain("A dupla está em dia");
    expect(folha().textContent).toContain("Cada um ficou no seu dia");
    expect(
      folha().querySelector('[role="checkbox"][aria-checked="true"]')
    ).toBeNull();
    desmontar();
  });
});
