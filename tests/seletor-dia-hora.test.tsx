// @vitest-environment jsdom

// REALIZA-530 — o SeletorDiaHora virou O jeito de escolher dia+hora:
// sem `sugestoes` cai no modo manual (dois campos nativos sempre visíveis,
// janela civil por `modo`/`piso`/`teto`), com `sugestoes` mostra os chips
// e o "Outro dia" abre o picker nativo; o motivo da remarcação só é
// obrigatório quando o par escolhido difere de `compararCom`; o select
// primário de encontro preenche a data oficial do guia via `dataPorNumero`.
// No jsdom o matchMedia nunca casa → ramo mobile (Sheet em portal, então
// as queries rolam no document, não no `alvo` do montar).

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";

const pushMock = vi.hoisted(() => vi.fn());
const refreshMock = vi.hoisted(() => vi.fn());
const registrarRetroMock = vi.hoisted(() =>
  vi.fn(async () => ({ ok: true, encontroId: "e1" }))
);
const toastErrorMock = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock, push: pushMock }),
}));
vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: toastErrorMock, warning: vi.fn(), info: vi.fn() },
}));
vi.mock("@/lib/actions", () => ({
  agendarEncontroJovem: vi.fn(async () => ({ ok: true })),
  conflitoEncontro: vi.fn(async () => ({ conflitos: [] })),
  registrarEncontroRetroativo: registrarRetroMock,
  disponibilidadesDaDupla: vi.fn(async () => ({ mentor: [], jovem: [], jovemNome: null })),
}));
vi.mock("@/lib/actions-jovem", () => ({
  registrarRetroativoJovem: vi.fn(async () => ({ ok: true, encontroId: "e1" })),
}));
vi.mock("@/lib/actions-avaliacao", () => ({
  submeterAvaliacao: vi.fn(async () => ({ ok: true })),
  definirVisibilidadeAvaliacao: vi.fn(async () => ({ ok: true })),
}));

import {
  SeletorDiaHora,
  ddmm,
  fimDe,
  type SeletorSugestoes,
} from "@/components/seletor-dia-hora";
import { JovemAgendarDialog } from "@/components/jovem-agendar-dialog";
import { JovemRetroativoDialog } from "@/components/jovem-retroativo-dialog";
import { RegistrarRetroativoDialog } from "@/components/registrar-retroativo-dialog";
import { AgendarEncontroDialog } from "@/components/agendar-encontro-dialog";
import { JovemAvaliacaoEncadeada } from "@/components/jovem-avaliacao-encadeada";
import { perfilDeEncontros } from "@/lib/sugestoes-encontro";
import { assentar, botao, clicar, clicarItem, digitar, esperar, montar } from "./dom";

const ler = (p: string) =>
  readFileSync(resolve(process.cwd(), p), "utf8");

const HOJE = "2026-11-21"; // sábado — a janela civil dos testes é fixa

const base = {
  aberto: true,
  onAberto: () => {},
  numero: 6,
  pending: false,
  aviso: null as string | null,
  onAviso: () => {},
  hoje: HOJE,
};

const SUGESTOES: SeletorSugestoes = {
  datas: [
    { data: "2026-11-25", origem: "padrao", peso: 1 },
    { data: "2026-11-27", origem: "padrao", peso: 1 },
  ],
  perfil: perfilDeEncontros([], new Date(`${HOJE}T12:00:00-03:00`)),
  disponibilidade: null,
  ocupados: [],
  duracaoMin: 60,
  hoje: HOJE,
  janela: null,
};

const campoDia = () =>
  document.querySelector<HTMLInputElement>('input[type="date"]')!;
const campoHora = () =>
  document.querySelector<HTMLInputElement>('input[type="time"]')!;
/** nome visível do campo — o `<label for>` que o modo manual liga ao input */
const rotuloDe = (el: HTMLInputElement) =>
  document.querySelector(`label[for="${el.id}"]`)?.textContent;
/** o confirmar segue clicável: com campo faltando ele cobra em vez de enviar */
async function cobra(mensagem: string, enviar: ReturnType<typeof vi.fn>) {
  act(() => clicar(botao(document.body, "Confirmar")));
  await assentar();
  expect(enviar).not.toHaveBeenCalled();
  expect(document.querySelector('[role="alert"]')?.textContent).toBe(mensagem);
}
const dialogoAtual = () =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1)!;
const campoDiaDo = (dlg: HTMLElement) =>
  dlg.querySelector<HTMLInputElement>('input[type="date"]')!;
const campoHoraDo = (dlg: HTMLElement) =>
  dlg.querySelector<HTMLInputElement>('input[type="time"]')!;

/** Abre o select do Base UI e commita o item pelo texto — o gesto de
 *  mouse completo mora no `clicarItem` do harness. */
async function escolherNoSelect(trigger: HTMLElement, texto: string) {
  act(() => clicar(trigger));
  await esperar();
  const item = [...document.querySelectorAll<HTMLElement>('[data-slot="select-item"]')].find(
    (i) => i.textContent?.includes(texto)
  );
  if (!item) throw new Error(`item "${texto}" não achado no select`);
  act(() => clicarItem(item));
  await esperar();
}

describe("helpers de rótulo", () => {
  it("ddmm corta a data civil; fimDe soma a duração na faixa", () => {
    expect(ddmm("2026-12-01")).toBe("01/12");
    expect(fimDe("19:00", 60)).toBe("20:00");
    expect(fimDe("23:30", 60)).toBe("00:30");
  });
});

describe("modo manual (sem sugestoes)", () => {
  it("mostra os campos de dia e horário direto, sem chips", async () => {
    const { desmontar } = montar(
      <SeletorDiaHora {...base} onConfirmar={vi.fn()} />
    );
    await assentar();
    // os dois campos nativos nascem montados — nada de chip/radiogroup
    expect(campoDia()).not.toBeNull();
    expect(campoHora()).not.toBeNull();
    expect(rotuloDe(campoDia())).toBe("Dia");
    expect(rotuloDe(campoHora())).toBe("Horário");
    expect(document.querySelector('[role="radiogroup"]')).toBeNull();
    desmontar();
  });

  it("confirma só com os dois campos preenchidos e aponta o que falta", async () => {
    const enviar = vi.fn();
    const { desmontar } = montar(
      <SeletorDiaHora {...base} onConfirmar={enviar} />
    );
    await assentar();
    await cobra("Escolha o dia.", enviar);
    expect(document.activeElement).toBe(campoDia());
    // horário sozinho não libera — a data segue vazia
    act(() => digitar(campoHora(), "19:00"));
    await assentar();
    await cobra("Escolha o dia.", enviar);
    // a data preenche o par — e a hora vazia cai em 19:00, o horário típico
    act(() => digitar(campoDia(), "2026-12-01"));
    await assentar();
    expect(campoHora().value).toBe("19:00");
    expect(document.querySelector('[role="alert"]')).toBeNull();
    // limpar a hora volta a cobrar — os dois são obrigatórios
    act(() => digitar(campoHora(), ""));
    await assentar();
    await cobra("Escolha o horário.", enviar);
    act(() => digitar(campoHora(), "19:00"));
    await assentar();
    act(() => clicar(botao(document.body, "Confirmar")));
    await assentar();
    expect(enviar).toHaveBeenCalledWith("2026-12-01", "19:00", 6, null);
    desmontar();
  });

  it("janela civil: min = amanhã no futuro; piso/teto explícitos ganham", async () => {
    const { desmontar, atualizar } = montar(
      <SeletorDiaHora {...base} onConfirmar={vi.fn()} />
    );
    await assentar();
    // futuro sem piso: o "Outro dia" não aceita hoje nem passado
    expect(campoDia().min).toBe("2026-11-22");
    expect(campoDia().max).toBe("");
    atualizar(
      <SeletorDiaHora
        {...base}
        piso="2026-11-25"
        teto="2026-12-31"
        onConfirmar={vi.fn()}
      />
    );
    await assentar();
    expect(campoDia().min).toBe("2026-11-25");
    expect(campoDia().max).toBe("2026-12-31");
    // piso="" pede "sem borda" — o agendar dual aceita passado (retroativo)
    atualizar(<SeletorDiaHora {...base} piso="" onConfirmar={vi.fn()} />);
    await assentar();
    expect(campoDia().min).toBe("");
    desmontar();
  });

  it("resumo do rodapé acompanha o par escolhido e espelha via onMudanca", async () => {
    const mudanca = vi.fn();
    const { desmontar } = montar(
      <SeletorDiaHora {...base} onMudanca={mudanca} onConfirmar={vi.fn()} />
    );
    await assentar();
    const resumo = () =>
      document.querySelector('[aria-live="polite"]')!.textContent;
    expect(resumo()).toBe("Escolha o dia e o horário");
    act(() => digitar(campoDia(), "2026-12-01"));
    await assentar();
    expect(resumo()).toBe("Terça, 1º de dezembro, às 19:00");
    expect(mudanca).toHaveBeenLastCalledWith({
      data: "2026-12-01",
      hora: "19:00",
      numero: 6,
    });
    desmontar();
  });
});

describe("modo retroativo", () => {
  it("limita o dia a hoje pra trás e `inicial` pré-preenche o par", async () => {
    const { desmontar } = montar(
      <SeletorDiaHora
        {...base}
        modo="retroativo"
        rotuloDia="Quando foi"
        inicial={{ data: "2026-11-19", hora: "18:45" }}
        onConfirmar={vi.fn()}
      />
    );
    await assentar();
    expect(document.body.textContent).toContain("Quando foi");
    expect(rotuloDe(campoDia())).toBe("Quando foi");
    expect(rotuloDe(campoHora())).toBe("Horário");
    expect(campoDia().max).toBe(HOJE);
    expect(campoDia().min).toBe(""); // retroativo não tem piso por padrão
    expect(campoDia().value).toBe("2026-11-19");
    expect(campoHora().value).toBe("18:45");
    // o par completo já libera o confirmar na abertura (correção de data)
    expect(botao(document.body, "Confirmar").disabled).toBe(false);
    desmontar();
  });

  it("`teto` explícito ganha do hoje no max", async () => {
    const { desmontar } = montar(
      <SeletorDiaHora
        {...base}
        modo="retroativo"
        teto="2026-11-10"
        onConfirmar={vi.fn()}
      />
    );
    await assentar();
    expect(campoDia().max).toBe("2026-11-10");
    desmontar();
  });
});

describe("motivo da remarcação (pedeMotivo + compararCom)", () => {
  const props = {
    ...base,
    pedeMotivo: true,
    compararCom: { data: "2026-11-30", hora: "19:00" },
    inicial: { data: "2026-11-30", hora: "19:00" },
  };

  it("mesmo par: sem campo de motivo, confirmar livre", async () => {
    const confirmar = vi.fn();
    const { desmontar } = montar(
      <SeletorDiaHora {...props} onConfirmar={confirmar} />
    );
    await assentar();
    expect(document.querySelector("#motivo-select")).toBeNull();
    const btn = botao(document.body, "Confirmar");
    expect(btn.disabled).toBe(false);
    // mesma data: confirmar sai sem motivo — a RPC não cobra
    act(() => clicar(btn));
    await assentar();
    expect(confirmar).toHaveBeenCalledWith("2026-11-30", "19:00", 6, null);
    desmontar();
  });

  it("data nova mostra o motivo e cobra antes de confirmar", async () => {
    const confirmar = vi.fn();
    const { desmontar } = montar(
      <SeletorDiaHora {...props} onConfirmar={confirmar} />
    );
    await assentar();
    act(() => digitar(campoDia(), "2026-12-02"));
    await assentar();
    // o par mudou → o motivo aparece e vira obrigatório
    const btn = botao(document.body, "Confirmar");
    await cobra("Escolha o motivo da remarcação.", confirmar);
    expect(document.activeElement?.id).toBe("motivo-select");
    await escolherNoSelect(
      document.querySelector<HTMLElement>("#motivo-select")!,
      "Conflito de agenda"
    );
    act(() => clicar(btn));
    await assentar();
    // o caller recebe o preset cru — cada superfície resolve label/texto
    expect(confirmar).toHaveBeenCalledWith("2026-12-02", "19:00", 6, {
      preset: "conflito",
      outro: "",
    });
    desmontar();
  });

  it("'Outro motivo' exige o texto livre (2+ chars) pra confirmar", async () => {
    const confirmar = vi.fn();
    const { desmontar } = montar(
      <SeletorDiaHora {...props} onConfirmar={confirmar} />
    );
    await assentar();
    act(() => digitar(campoDia(), "2026-12-02"));
    await assentar();
    await escolherNoSelect(
      document.querySelector<HTMLElement>("#motivo-select")!,
      "Outro motivo"
    );
    const livre = document.querySelector<HTMLInputElement>("#motivo_outro")!;
    expect(livre).not.toBeNull();
    const btn = botao(document.body, "Confirmar");
    // preset "outro" com texto vazio/curto não envia
    await cobra("Escreva o motivo.", confirmar);
    act(() => digitar(livre, "x"));
    await assentar();
    await cobra("Escreva o motivo.", confirmar);
    act(() => digitar(livre, "prova na escola"));
    await assentar();
    act(() => clicar(btn));
    await assentar();
    expect(confirmar).toHaveBeenCalledWith("2026-12-02", "19:00", 6, {
      preset: "outro",
      outro: "prova na escola",
    });
    desmontar();
  });
});

describe("select primário de encontro (encontroPrimario)", () => {
  it("mostra o select rotulado e `dataPorNumero` preenche o par do guia", async () => {
    const confirmar = vi.fn();
    const { desmontar } = montar(
      <SeletorDiaHora
        {...base}
        modo="retroativo"
        numeros={[3, 4]}
        encontroPrimario
        idEncontro="retro-numero-select"
        rotuloEncontro="Qual encontro foi"
        rotuloNumero={(n) => `${n}º encontro`}
        dataPorNumero={(n) =>
          n === 4 ? { data: "2026-11-18", hora: "18:30" } : null
        }
        onConfirmar={confirmar}
      />
    );
    await assentar();
    // o select abre no topo com o rótulo ligando o trigger
    const trigger =
      document.querySelector<HTMLElement>("#retro-numero-select")!;
    expect(trigger).not.toBeNull();
    expect(trigger.getAttribute("aria-labelledby")).toContain(
      "rotulo-encontro"
    );
    expect(document.querySelector("#rotulo-encontro")?.textContent).toBe(
      "Qual encontro foi"
    );
    // trocar o encontro puxa a data oficial do guia (data+hora explícitas)
    await escolherNoSelect(trigger, "4º encontro");
    expect(campoDia().value).toBe("2026-11-18");
    expect(campoHora().value).toBe("18:30");
    act(() => clicar(botao(document.body, "Confirmar")));
    await assentar();
    expect(confirmar).toHaveBeenCalledWith("2026-11-18", "18:30", 4, null);
    desmontar();
  });
});

describe("chips com sugestoes — 'Outro dia' abre o picker nativo", () => {
  it("clique no chip mostra o campo e chama showPicker uma vez", async () => {
    const spy = vi.fn();
    // jsdom não tem showPicker: definido no teste, o código chama ele
    // (typeof === "function") em vez do fallback de foco
    (HTMLInputElement.prototype as unknown as Record<string, unknown>).showPicker = spy;
    const { desmontar } = montar(
      <SeletorDiaHora
        {...base}
        sugestoes={SUGESTOES}
        inicial={{ data: "2026-11-25", hora: "19:00", origem: "padrao" }}
        onConfirmar={vi.fn()}
      />
    );
    try {
      await assentar();
      // com `inicial` num chip, o campo de data nasce fora de cena
      expect(document.querySelector('input[type="date"]')).toBeNull();
      act(() => clicar(botao(document.body, "Outro dia")));
      await esperar();
      const dia = campoDia();
      expect(dia).not.toBeNull();
      expect(spy).toHaveBeenCalledTimes(1);
      // o campo não abre vazio: o valor já digitado (o `inicial`) volta a valer
      expect(dia.value).toBe("2026-11-25");
    } finally {
      delete (HTMLInputElement.prototype as unknown as Record<string, unknown>)
        .showPicker;
      desmontar();
    }
  });

  it("sem showPicker o fallback é o foco no campo", async () => {
    const { desmontar } = montar(
      <SeletorDiaHora
        {...base}
        sugestoes={SUGESTOES}
        inicial={{ data: "2026-11-25", hora: "19:00", origem: "padrao" }}
        onConfirmar={vi.fn()}
      />
    );
    await assentar();
    act(() => clicar(botao(document.body, "Outro dia")));
    await esperar();
    // sem showPicker o rAF cai no focus() — o gesto não se perde
    expect(document.activeElement).toBe(campoDia());
    desmontar();
  });
});

describe("remarcar: o próprio encontro não ocupa o lugar dele", () => {
  const noDia = (hora: string, rotulo: string) => ({
    inicio: new Date(`2026-11-25T${hora}:00-03:00`).toISOString(),
    rotulo,
    rotuloArtigo: rotulo,
  });
  const chips = () =>
    [...document.querySelectorAll('[role="radio"]')].map(
      (el) => el.getAttribute("aria-label") ?? el.textContent ?? ""
    );

  async function abrir(ocupados: SeletorSugestoes["ocupados"]) {
    const { desmontar } = montar(
      <SeletorDiaHora
        {...base}
        numero={5}
        modo="futuro"
        pedeMotivo
        compararCom={{ data: "2026-11-25", hora: "19:00" }}
        inicial={{ data: "2026-11-25", hora: "19:00" }}
        sugestoes={{ ...SUGESTOES, ocupados }}
        onConfirmar={() => {}}
      />
    );
    await assentar();
    const tela = { chips: chips().join(" "), texto: document.body.textContent };
    desmontar();
    return tela;
  }

  it("tira só o encontro que está mudando", async () => {
    const { chips, texto } = await abrir([
      noDia("19:00", "5º encontro com Ricardo"),
    ]);
    expect(chips).toContain("19:00");
    expect(chips).not.toContain("5º encontro com Ricardo");
    expect(texto).not.toContain("sugeridos estão ocupados");
  });

  it("outro compromisso no mesmo instante segue avisado", async () => {
    const { chips } = await abrir([
      noDia("19:00", "5º encontro com Ricardo"),
      noDia("19:00", "Sessão com Sofia"),
    ]);
    expect(chips).toContain("Sessão com Sofia");
  });
});

describe("dialogs que embrulham o seletor", () => {
  it("JovemAgendarDialog: select 'Qual encontro?' (#numero-select) preenche a data", async () => {
    const { alvo, desmontar } = montar(
      <JovemAgendarDialog
        duplaId="d1"
        atual={null}
        numeros={[
          { numero: 3 },
          { numero: 4, data: "2026-11-19" },
        ]}
      />
    );
    act(() => clicar(botao(alvo, "Agendar encontro")));
    await assentar();
    const trigger = document.querySelector<HTMLElement>("#numero-select");
    expect(trigger).not.toBeNull();
    expect(document.querySelector("#rotulo-encontro")?.textContent).toBe(
      "Qual encontro?"
    );
    await escolherNoSelect(trigger!, "4º encontro");
    // a data oficial do guia entra no campo — a hora cai em 19:00
    expect(campoDia().value).toBe("2026-11-19");
    expect(campoHora().value).toBe("19:00");
    // o link da chamada mora no slot children do seletor
    expect(document.querySelector<HTMLInputElement>("#link")).not.toBeNull();
    desmontar();
  });

  it("JovemRetroativoDialog abre no encontro alvo da pendência", async () => {
    const { alvo, desmontar } = montar(
      <JovemRetroativoDialog
        duplaId="d1"
        numeros={[4, 5]}
        numeroInicial={5}
      />
    );
    act(() => clicar(botao(alvo, "Registrar encontro")));
    await assentar();
    expect(document.querySelector("#retro-numero-select")?.textContent).toContain(
      "5º encontro"
    );
    desmontar();
  });

  it("JovemRetroativoDialog encadeia a avaliação do encontro recém-registrado", async () => {
    const { alvo, desmontar } = montar(
      <>
        <JovemRetroativoDialog
          duplaId="d1"
          numeros={[4]}
          primeiroNome="Maria"
        />
        <JovemAvaliacaoEncadeada />
      </>
    );
    act(() => clicar(botao(alvo, "Registrar encontro")));
    await assentar();
    act(() => {
      digitar(campoDia(), "2026-11-20");
      digitar(campoHora(), "19:00");
    });
    await assentar();
    act(() => clicar(botao(document.querySelector('[role="dialog"]')!, "Registrar encontro")));
    await assentar();
    const titulo = document.querySelector('[data-slot="dialog-title"]');
    expect(titulo?.textContent).toContain("4º encontro");
    expect(document.body.textContent).toContain("Agora não");
    expect(document.body.textContent).toContain("só a nota é obrigatória");
    act(() => clicar(botao(document, "Agora não")));
    await assentar();
    desmontar();
  });

  it("RegistrarRetroativoDialog pede navegação server-side na rota dedicada", async () => {
    pushMock.mockClear();
    refreshMock.mockClear();
    registrarRetroMock.mockClear();
    const { alvo, desmontar } = montar(
      <RegistrarRetroativoDialog
        duplaId="d1"
        faltantes={[{ numero: 4, dataSugerida: "2026-11-20" }]}
      />
    );
    act(() => clicar(botao(alvo, "Registrar encontro")));
    await assentar();
    const dlg = dialogoAtual();
    act(() => {
      digitar(campoDiaDo(dlg), "2026-11-20");
      digitar(campoHoraDo(dlg), "19:00");
    });
    await assentar();
    act(() => clicar(botao(dlg, "Registrar encontro")));
    await assentar();
    expect(registrarRetroMock).toHaveBeenCalledWith(
      "d1",
      4,
      "2026-11-20T19:00",
      { proximoPasso: "rota" }
    );
    // a navegação real vem do redirect() da action — um push aqui recriaria
    // a corrida com o RSC payload revalidado da rota de origem
    expect(pushMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
    desmontar();
    document.querySelectorAll('[role="dialog"]').forEach((el) => el.remove());
  });

  it("RegistrarRetroativoDialog não trata NEXT_REDIRECT como falta de conexão", async () => {
    toastErrorMock.mockClear();
    registrarRetroMock.mockClear();
    const redirectErro = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;push;/duplas/d1/registrar/e1?fluxo=retroativo;307;",
    });
    registrarRetroMock.mockRejectedValueOnce(redirectErro);
    const { alvo, desmontar } = montar(
      <RegistrarRetroativoDialog
        duplaId="d1"
        faltantes={[{ numero: 4, dataSugerida: "2026-11-20" }]}
      />
    );
    act(() => clicar(botao(alvo, "Registrar encontro")));
    await assentar();
    const dlg = dialogoAtual();
    act(() => {
      digitar(campoDiaDo(dlg), "2026-11-20");
      digitar(campoHoraDo(dlg), "19:00");
    });
    await assentar();
    act(() => clicar(botao(dlg, "Registrar encontro")));
    await assentar();
    expect(registrarRetroMock).toHaveBeenCalled();
    expect(toastErrorMock).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("Sem conexão. Tente de novo.");
    desmontar();
    document.querySelectorAll('[role="dialog"]').forEach((el) => el.remove());
  });

  it("RegistrarRetroativoDialog com onCreated preserva o encadeamento inline", async () => {
    refreshMock.mockClear();
    registrarRetroMock.mockClear();
    const onCreated = vi.fn();
    const { alvo, desmontar } = montar(
      <RegistrarRetroativoDialog
        duplaId="d1"
        faltantes={[{ numero: 4, dataSugerida: "2026-11-20" }]}
        onCreated={onCreated}
      />
    );
    act(() => clicar(botao(alvo, "Registrar encontro")));
    await assentar();
    const dlg = dialogoAtual();
    act(() => {
      digitar(campoDiaDo(dlg), "2026-11-20");
      digitar(campoHoraDo(dlg), "19:00");
    });
    await assentar();
    act(() => clicar(botao(dlg, "Registrar encontro")));
    await assentar();
    expect(registrarRetroMock).toHaveBeenCalledWith(
      "d1",
      4,
      "2026-11-20T19:00",
      { proximoPasso: "inline" }
    );
    expect(onCreated).toHaveBeenCalledWith("e1", "2026-11-20");
    expect(refreshMock).toHaveBeenCalled();
    desmontar();
    document.querySelectorAll('[role="dialog"]').forEach((el) => el.remove());
  });

  it("AgendarEncontroDialog no ramo retroativo também delega a navegação ao servidor", async () => {
    pushMock.mockClear();
    refreshMock.mockClear();
    registrarRetroMock.mockClear();
    const { alvo, desmontar } = montar(
      <AgendarEncontroDialog
        duplaId="d1"
        numero={4}
        atual={null}
        sugerido="2026-11-20T19:00"
      />
    );
    act(() => clicar(botao(alvo, "Agendar encontro")));
    await assentar();
    const dlg = dialogoAtual();
    act(() => {
      digitar(campoDiaDo(dlg), "2026-11-20");
      digitar(campoHoraDo(dlg), "19:00");
    });
    await assentar();
    act(() => clicar(botao(dlg, "Registrar encontro")));
    await assentar();
    expect(registrarRetroMock).toHaveBeenCalledWith(
      "d1",
      4,
      "2026-11-20T19:00",
      { proximoPasso: "rota" }
    );
    expect(pushMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
    desmontar();
    document.querySelectorAll('[role="dialog"]').forEach((el) => el.remove());
  });

  it("AgendarEncontroDialog também não trata NEXT_REDIRECT como falta de conexão", async () => {
    toastErrorMock.mockClear();
    registrarRetroMock.mockClear();
    const redirectErro = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;push;/duplas/d1/registrar/e1?fluxo=retroativo;307;",
    });
    registrarRetroMock.mockRejectedValueOnce(redirectErro);
    const { alvo, desmontar } = montar(
      <AgendarEncontroDialog
        duplaId="d1"
        numero={4}
        atual={null}
        sugerido="2026-11-20T19:00"
      />
    );
    act(() => clicar(botao(alvo, "Agendar encontro")));
    await assentar();
    const dlg = dialogoAtual();
    act(() => {
      digitar(campoDiaDo(dlg), "2026-11-20");
      digitar(campoHoraDo(dlg), "19:00");
    });
    await assentar();
    act(() => clicar(botao(dlg, "Registrar encontro")));
    await assentar();
    expect(registrarRetroMock).toHaveBeenCalled();
    expect(toastErrorMock).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("Sem conexão. Tente de novo.");
    desmontar();
    document.querySelectorAll('[role="dialog"]').forEach((el) => el.remove());
  });

  it("JovemRetroativoDialog sem elegível: dialog pequeno com a fronteira explicada", async () => {
    document.querySelectorAll('[role="dialog"]').forEach((el) => el.remove());
    const { alvo, desmontar } = montar(
      <JovemRetroativoDialog duplaId="d1" numeros={[]} />
    );
    act(() => clicar(botao(alvo, "Registrar encontro")));
    await assentar();
    const dlg = document.querySelector('[role="dialog"]');
    expect(dlg?.textContent).toContain(
      "Não há encontro para você registrar agora."
    );
    expect(dlg?.textContent).toContain("quem registra é o seu mentor");
    desmontar();
  });
});

describe("guarda de fonte — os 4 dialogs largaram o datetime-local", () => {
  it("nenhum dialog nem o seletor voltam pro campo combinado", () => {
    for (const p of [
      "src/components/seletor-dia-hora.tsx",
      "src/components/agendar-encontro-dialog.tsx",
      "src/components/jovem-agendar-dialog.tsx",
      "src/components/jovem-retroativo-dialog.tsx",
      "src/components/registrar-retroativo-dialog.tsx",
    ]) {
      // o padrão proibido é o atributo — comentários que citam a regra
      // ("nunca datetime-local") são legítimos
      expect(ler(p), p).not.toMatch(/type="datetime-local"/);
    }
  });
});
