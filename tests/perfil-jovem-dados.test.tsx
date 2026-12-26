// @vitest-environment jsdom

// Perfil do jovem: uma linha por dado, e editar um não apaga os outros.

import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const perfilMock = vi.hoisted(() => vi.fn());
const fichaMock = vi.hoisted(() => vi.fn());
const refreshMock = vi.hoisted(() => vi.fn());
const marcaMock = vi.hoisted(() => vi.fn());
const confirmarMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/acao-propria", () => ({ marcaAcaoPropria: marcaMock }));
vi.mock("@/lib/actions", () => ({ updateMeuPerfil: perfilMock }));
vi.mock("@/lib/actions-selos", () => ({ salvarSelosDoPerfil: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/actions-jovem", () => ({
  setAvatarJovem: vi.fn(),
  salvarFichaJovem: fichaMock,
  salvarDisponibilidadeJovem: vi.fn(),
}));
vi.mock("@/lib/actions-cadastro", () => ({
  salvarMeuEnderecoCivil: vi.fn(),
  confirmarMeuCadastro: confirmarMock,
}));
vi.mock("@/lib/actions-endereco", () => ({ buscarCep: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock, push: vi.fn() }),
}));
vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

import { DadosJovem } from "@/components/perfil/dados-jovem";
import { FotoPerfil } from "@/components/perfil/foto-perfil";
import { LinhaDado } from "@/components/perfil/linha-dado";
import { ConquistasCard } from "@/app/(jovem)/jovem/perfil/conquistas-card";
import type { NiveisJornada } from "@/lib/conquistas";
import {
  camposQueFaltam,
  montarEnvio,
  proximoQueFalta,
  type DadosDoJovem,
} from "@/components/perfil/dados";
import { assentar, botao, clicar, digitar, esperar, montar } from "./dom";

const DADOS: DadosDoJovem = {
  nome: "Ana Beatriz",
  nomeSocial: "Bia",
  whatsapp: "11976123001",
  cidade: "São Paulo",
  uf: "SP",
  interesses: ["ENEM"],
  bio: "Estudo à noite.",
  ficha: {
    disponibilidade: null,
    objetivos: "Passar no ENEM",
    motivacao: "",
    escolaridade: "medio",
    endereco: null,
  },
};

const linha = (alvo: Element, rotulo: string) =>
  [...alvo.querySelectorAll("li button")].find((b) =>
    b.textContent!.startsWith(rotulo)
  )!;

async function editar(alvo: Element, rotulo: string, name: string, valor: string) {
  act(() => clicar(linha(alvo, rotulo)));
  await esperar();
  act(() =>
    digitar(document.body.querySelector<HTMLInputElement>(`[name="${name}"]`)!, valor)
  );
  act(() => clicar(botao(document.body, "Salvar")));
  await assentar();
}

const enviado = (mock: typeof perfilMock, n = 0) =>
  Object.fromEntries(mock.mock.calls[n][0] as FormData);

beforeEach(() => {
  perfilMock.mockReset().mockResolvedValue({ ok: true });
  fichaMock.mockReset().mockResolvedValue({ ok: true });
  confirmarMock.mockReset().mockResolvedValue({ ok: true });
  refreshMock.mockReset();
  marcaMock.mockReset();
});

describe("dados do jovem", () => {
  it("o que falta segue a ordem da tela, e sem ficha só o que é do perfil", () => {
    expect(camposQueFaltam(DADOS)).toEqual(["endereco", "disponibilidade", "motivacao"]);
    expect(camposQueFaltam({ ...DADOS, whatsapp: "", ficha: null })).toEqual(["whatsapp"]);
  });

  it("a ficha desce sempre com os três campos", () => {
    const editado = new FormData();
    editado.set("motivacao", "Quero dar aula");
    expect(Object.fromEntries(montarEnvio("motivacao", editado, DADOS))).toEqual({
      objetivos: "Passar no ENEM",
      motivacao: "Quero dar aula",
      escolaridade: "medio",
    });
  });

  it("WhatsApp manda só o WhatsApp, e a linha atualiza com Salvo", async () => {
    const { alvo, desmontar } = montar(
      <DadosJovem inicial={DADOS} origem={null} ongOrigem={null} precisaConfirmar={false} />
    );
    await editar(alvo, "WhatsApp", "whatsapp", "(11) 98888-7777");
    expect(enviado(perfilMock)).toEqual({ whatsapp: "(11) 98888-7777" });
    expect(fichaMock).not.toHaveBeenCalled();
    expect(linha(alvo, "WhatsApp").textContent).toContain("(11) 98888-7777");
    expect(linha(alvo, "WhatsApp").textContent).toContain("Salvo");
    desmontar();
  });

  it("duas gravações seguidas na ficha não apagam a primeira", async () => {
    const { alvo, desmontar } = montar(
      <DadosJovem inicial={DADOS} origem={null} ongOrigem={null} precisaConfirmar={false} />
    );
    await editar(alvo, "Objetivos", "objetivos", "Fazer pedagogia");
    await editar(alvo, "Motivação", "motivacao", "Quero dar aula");
    expect(enviado(fichaMock, 1)).toEqual({
      objetivos: "Fazer pedagogia",
      motivacao: "Quero dar aula",
      escolaridade: "medio",
    });
    desmontar();
  });

  it("erro do servidor fica ao lado do campo e a folha continua aberta", async () => {
    perfilMock.mockResolvedValue({ error: "Confira o WhatsApp: use DDD e o número completo." });
    const { alvo, desmontar } = montar(
      <DadosJovem inicial={DADOS} origem={null} ongOrigem={null} precisaConfirmar={false} />
    );
    await editar(alvo, "WhatsApp", "whatsapp", "(11) 9");
    expect(document.body.querySelector('[role="alert"]')?.textContent).toContain("Confira o WhatsApp");
    expect(document.body.querySelector('[name="whatsapp"]')).not.toBeNull();
    desmontar();
  });
});

const semFalta: DadosDoJovem = {
  ...DADOS,
  ficha: {
    ...DADOS.ficha!,
    disponibilidade: { celulas: [{ dia: "ter", periodo: "noite" }] },
    motivacao: "Dar aula",
    endereco: {
      cep: "01504001",
      logradouro: "Rua A",
      numero: "1",
      complemento: null,
      bairro: "Centro",
      cidade: "São Paulo",
      uf: "SP",
    },
  },
};

const tela = (inicial: DadosDoJovem, precisaConfirmar = false) =>
  montar(
    <DadosJovem
      inicial={inicial}
      origem={null}
      ongOrigem={null}
      precisaConfirmar={precisaConfirmar}
    />
  );

const botaoDaFolha = (texto: string) =>
  [...document.body.querySelectorAll("button")].find((b) => b.textContent === texto);

describe("Completar e estados da lista", () => {
  it("Salvar e continuar segue para o próximo, sem voltar, e só atualiza ao fechar", async () => {
    const { alvo, desmontar } = tela({
      ...semFalta,
      ficha: { ...semFalta.ficha!, objetivos: "", motivacao: "" },
    });
    act(() => clicar(botao(alvo, "Completar")));
    await esperar();
    act(() => digitar(document.body.querySelector<HTMLTextAreaElement>('[name="objetivos"]')!, "Fazer pedagogia"));
    act(() => clicar(botaoDaFolha("Salvar e continuar")!));
    await assentar();
    await act(() => new Promise((r) => setTimeout(r, 120)));
    const campo = document.body.querySelector<HTMLTextAreaElement>('[name="motivacao"]')!;
    expect(document.activeElement).toBe(campo);
    expect(marcaMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();

    // o último: sem "continuar", mesmo que ficasse algo em branco acima
    expect(botaoDaFolha("Salvar e continuar")).toBeUndefined();
    act(() => digitar(campo, "Dar aula"));
    act(() => clicar(botaoDaFolha("Salvar")!));
    await assentar();
    expect(enviado(fichaMock, 1)).toMatchObject({ objetivos: "Fazer pedagogia", motivacao: "Dar aula" });
    expect(marcaMock).toHaveBeenCalledTimes(1);
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(alvo.textContent).not.toContain("Completar");
    desmontar();
  });

  it("o que ficou em branco não volta na mesma passada", () => {
    const vazio = { ...semFalta, whatsapp: "", bio: "" };
    expect(proximoQueFalta(vazio, "whatsapp")).toBe("bio");
    expect(proximoQueFalta(vazio, "bio")).toBeUndefined();
  });

  it("nada faltando: sem Completar", () => {
    const { alvo, desmontar } = tela(semFalta);
    expect(alvo.textContent).not.toContain("Completar");
    expect(alvo.textContent).not.toContain("Adicionar");
    desmontar();
  });

  it("sem ficha: aviso, sem Mentoria nem Endereço", () => {
    const { alvo, desmontar } = tela({ ...DADOS, ficha: null });
    expect(alvo.textContent).toContain("ativando sua ficha");
    expect(alvo.textContent).not.toContain("Disponibilidade");
    expect(alvo.querySelector("#endereco")).toBeNull();
    desmontar();
  });

  it("cadastro a confirmar chama a action", async () => {
    const { alvo, desmontar } = tela(semFalta, true);
    act(() => clicar(botao(alvo, "Está tudo certo")));
    await assentar();
    expect(confirmarMock).toHaveBeenCalledTimes(1);
    desmontar();
  });
});

describe("nível no cartão de conquistas", () => {
  const nivel = (extra: object) =>
    ({
      atual: "constancia",
      sessao: false,
      parada: null,
      proximo: null,
      faixas: [
        { chave: "constancia", titulo: "Constância", estado: "ganho", glifo: { tipo: "nivel", chave: "constancia" }, tom: { cor: "#000", tinta: "#fff" } },
        { chave: "veterania", titulo: "Veterania", estado: "futuro", glifo: { tipo: "nivel", chave: "veterania" }, tom: { cor: "#000", tinta: "#fff" } },
      ],
      ...extra,
    }) as unknown as NiveisJornada;
  const cartao = (n: NiveisJornada) =>
    montar(
      <ConquistasCard dono="p" conquistas={[]} futuras={[]} nivel={n} fontes={[]} opcoes={[]} escolhidas={[]} />
    );

  it("dupla pausada diz por que a contagem parou", () => {
    const { alvo, desmontar } = cartao(
      nivel({ parada: "pausada", proximo: { chave: "veterania", falta: null, dias: null, encontros: { atual: 4, alvo: 8 } } })
    );
    expect(alvo.textContent).toContain("Sua dupla está pausada");
    desmontar();
  });

  it("última faixa: jornada completa, sem barra", () => {
    const { alvo, desmontar } = cartao(nivel({}));
    expect(alvo.textContent).toContain("Jornada completa");
    expect(alvo.querySelector('[role="progressbar"]')).toBeNull();
    desmontar();
  });
});

describe("foto do jovem", () => {
  it("sem foto a câmera vai direto ao arquivo, sem menu", () => {
    const { alvo, desmontar } = montar(
      <FotoPerfil nome="Bia" pasta="p" src={null} fallbackSrc={null} />
    );
    const escolher = vi.spyOn(HTMLInputElement.prototype, "click");
    act(() => clicar(alvo.querySelector('[aria-label="Trocar foto"]')!));
    expect(escolher).toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("Remover foto");
    escolher.mockRestore();
    desmontar();
  });

  it("com foto a câmera oferece trocar e remover", async () => {
    const { alvo, desmontar } = montar(
      <FotoPerfil nome="Bia" pasta="p" src="/foto.png" fallbackSrc={null} />
    );
    expect(document.body.textContent).not.toContain("Remover foto");
    act(() => clicar(alvo.querySelector('[aria-label="Trocar ou remover foto"]')!));
    await esperar();
    expect(document.body.textContent).toContain("Trocar foto");
    expect(document.body.textContent).toContain("Remover foto");
    desmontar();
  });
});

describe("linha de dado só de leitura", () => {
  it("sem aoTocar não há botão, e o vazio não convida a editar", () => {
    const { alvo, desmontar } = montar(
      <ul>
        <LinhaDado rotulo="Objetivos" valor="" />
      </ul>
    );
    expect(alvo.querySelector("button")).toBeNull();
    expect(alvo.textContent).toBe("ObjetivosNão informado");
    desmontar();
  });
});
