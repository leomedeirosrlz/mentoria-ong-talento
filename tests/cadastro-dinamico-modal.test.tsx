// @vitest-environment jsdom

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CadastroDinamicoModal,
  type DadosIniciaisModalCadastro,
} from "@/components/cadastro-dinamico-modal";
import { HomeDestaques, HomeDestaquesCadastro } from "@/components/destaques";
import { filtrarResumoCadastroPorCampanha } from "@/components/destaques/home-destaques";
import type { ResumoCadastroDinamico } from "@/lib/cadastro-lacunas";
import { montarDestaques } from "@/lib/destaques";
import type { Endereco } from "@/lib/types";
import { assentar, clicar, digitar, montar, submeter } from "./dom";

const refreshMock = vi.fn();
const toastSuccessMock = vi.fn();
const toastErrorMock = vi.fn();
const salvarMeuEnderecoCivilMock = vi.fn();
const confirmarMeuCadastroMock = vi.fn();
const updateMeuPerfilMock = vi.fn();
const setAvatarPathMock = vi.fn();
const salvarDisponibilidadeJovemMock = vi.fn();
const salvarFichaJovemMock = vi.fn();
const setAvatarJovemMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock, push: vi.fn() }),
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccessMock(...args),
    error: (...args: unknown[]) => toastErrorMock(...args),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock("@/lib/actions-cadastro", () => ({
  salvarMeuEnderecoCivil: (...args: unknown[]) =>
    salvarMeuEnderecoCivilMock(...args),
  confirmarMeuCadastro: (...args: unknown[]) =>
    confirmarMeuCadastroMock(...args),
}));

vi.mock("@/lib/actions", () => ({
  updateMeuPerfil: (...args: unknown[]) => updateMeuPerfilMock(...args),
  setAvatarPath: (...args: unknown[]) => setAvatarPathMock(...args),
}));

vi.mock("@/lib/actions-jovem", () => ({
  salvarDisponibilidadeJovem: (...args: unknown[]) =>
    salvarDisponibilidadeJovemMock(...args),
  salvarFichaJovem: (...args: unknown[]) => salvarFichaJovemMock(...args),
  setAvatarJovem: (...args: unknown[]) => setAvatarJovemMock(...args),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    storage: {
      from: () => ({
        upload: vi.fn(async () => ({ error: null })),
      }),
    },
  }),
}));

vi.mock("@/lib/actions-endereco", () => ({
  buscarCep: vi.fn(async () => ({ kind: "nao_encontrado" })),
}));

const ENDERECO_BR: Endereco = {
  logradouro: "Rua Vergueiro",
  numero: "1200",
  complemento: "Ap 42",
  bairro: "Liberdade",
  cidade: "São Paulo",
  uf: "SP",
  cep: "01504001",
};

const ENDERECO_EXTERIOR: Endereco = {
  logradouro: "250 Bloor St W",
  numero: null,
  complemento: "M8X 0B2",
  bairro: null,
  cidade: "Toronto, Canadá",
  uf: null,
  cep: null,
  sem_cep_br: true,
};

function dadosAdulto(
  patch: Partial<DadosIniciaisModalCadastro> = {}
): DadosIniciaisModalCadastro {
  return {
    profileId: "prof-1",
    nomeExibicao: "Fernanda Telles",
    papel: "mentor_dpp",
    ehMentor: true,
    endereco: null,
    whatsapp: "11988887777",
    disponibilidade: { celulas: [{ dia: "seg", periodo: "noite" }] },
    avatarPath: "prof-1/foto.png",
    avatarUrl: "https://cdn.local/prof-1/foto.png",
    bio: "Mentora desde 2025",
    dataNascimento: "1990-05-10",
    genero: "feminino",
    origem: "Indicação",
    motivacao: "Quero apoiar jovens",
    prefGeneroPar: "indiferente",
    consentLgpdEm: "2026-01-01T00:00:00Z",
    mentorExperienciaPrevia: "Experiência prévia preservada",
    mentorFormacaoExterna: "Formação externa preservada",
    ...patch,
  };
}

function dadosJovem(
  patch: Partial<DadosIniciaisModalCadastro> = {}
): DadosIniciaisModalCadastro {
  return {
    profileId: "prof-jovem",
    nomeExibicao: "Bia Souza",
    papel: "mentorado",
    endereco: ENDERECO_BR,
    whatsapp: "11977776666",
    disponibilidade: null,
    avatarPath: "prof-jovem/foto.png",
    avatarUrl: "https://cdn.local/prof-jovem/foto.png",
    bio: "Estudo no 2º ano",
    objetivos: null,
    motivacao: null,
    escolaridade: null,
    ...patch,
  };
}

let desmontarAtual: (() => void) | null = null;

beforeEach(() => {
  vi.clearAllMocks();
  salvarMeuEnderecoCivilMock.mockResolvedValue({ ok: true, endereco: ENDERECO_BR });
  confirmarMeuCadastroMock.mockResolvedValue({
    ok: true,
    confirmadoEm: "2026-12-04T12:00:00Z",
  });
  updateMeuPerfilMock.mockResolvedValue({ ok: true });
  setAvatarPathMock.mockResolvedValue({ ok: true });
  salvarDisponibilidadeJovemMock.mockResolvedValue({ ok: true });
  salvarFichaJovemMock.mockResolvedValue({ ok: true });
  setAvatarJovemMock.mockResolvedValue({ ok: true });
});

afterEach(() => {
  desmontarAtual?.();
  desmontarAtual = null;
  document.body.innerHTML = "";
  window.sessionStorage.clear();
});

const MODAL_SEL = '[data-slot="dialog-content"], [data-slot="sheet-content"]';
const MODAL_ROOT_SEL = '[data-slot="dialog"], [data-slot="sheet"]';

describe("CadastroDinamicoModal (Spec 035 F6)", () => {
  it("modo lacunas parciais renderiza apenas o grupo faltante, nunca RG/CPF/responsável, e salva endereço + confirma", async () => {
    const onOpenChange = vi.fn();
    const resumo: ResumoCadastroDinamico = {
      modo: "adulto",
      lacunas: [{ id: "endereco", rotulo: "Endereço", prioritaria: true }],
      precisaConfirmar: true,
      gruposParaConferir: ["whatsapp", "disponibilidade", "foto", "bio", "dados_pessoais"],
    };

    const m = montar(
      <CadastroDinamicoModal
        open
        onOpenChange={onOpenChange}
        resumo={resumo}
        dadosIniciais={dadosAdulto({ endereco: null })}
        perfilHref="/perfil"
      />
    );
    desmontarAtual = m.desmontar;

    const dialog = document.body.querySelector(MODAL_SEL) as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("Complete seu endereço");
    expect(dialog.textContent).toContain(
      "Dados já preenchidos pela coordenação (conferir)"
    );
    expect(dialog.textContent).not.toContain("—");

    // Usa FormSurface: botão principal no footer se associa ao <form> via form={id}
    const form = dialog.querySelector("form") as HTMLFormElement;
    expect(form.id).toBeTruthy();
    const submitBtn = dialog.querySelector(
      `button[type="submit"][form="${form.id}"]`
    ) as HTMLButtonElement | null;
    expect(submitBtn).not.toBeNull();

    // Só endereço está aberto: WhatsApp e Bio não entram como inputs editáveis
    expect(dialog.querySelector('input[name="end_cep"]')).not.toBeNull();
    expect(dialog.querySelector('input[name="cdm_whatsapp"]')).toBeNull();
    expect(dialog.querySelector('textarea[name="cdm_bio"]')).toBeNull();

    // Zero campos civis proibidos (RG, CPF, nome_civil, responsável)
    expect(dialog.querySelector('input[name*="rg"]')).toBeNull();
    expect(dialog.querySelector('input[name*="cpf"]')).toBeNull();
    expect(dialog.querySelector('input[name*="nome_civil"]')).toBeNull();
    expect(dialog.querySelector('input[name*="responsavel"]')).toBeNull();

    const linkPerfil = dialog.querySelector('a[href="/perfil"]');
    expect(linkPerfil?.textContent).toContain("Abrir perfil completo");

    act(() => {
      digitar(dialog.querySelector('input[name="end_cep"]') as HTMLInputElement, "01504001");
      digitar(
        dialog.querySelector('input[name="end_logradouro"]') as HTMLInputElement,
        "Rua Vergueiro"
      );
      digitar(dialog.querySelector('input[name="end_numero"]') as HTMLInputElement, "1200");
      digitar(dialog.querySelector('input[name="end_bairro"]') as HTMLInputElement, "Liberdade");
      digitar(dialog.querySelector('input[name="end_cidade"]') as HTMLInputElement, "São Paulo");
      digitar(dialog.querySelector('input[name="end_uf"]') as HTMLInputElement, "SP");
    });

    const formEl = dialog.querySelector("form") as HTMLFormElement;
    act(() => submeter(formEl));
    await assentar();

    expect(salvarMeuEnderecoCivilMock).toHaveBeenCalledTimes(1);
    const fdEnviado = salvarMeuEnderecoCivilMock.mock.calls[0][0] as FormData;
    expect(fdEnviado.get("cep")).toBe("01504-001");
    expect(fdEnviado.get("logradouro")).toBe("Rua Vergueiro");
    expect(fdEnviado.get("uf")).toBe("SP");

    expect(updateMeuPerfilMock).not.toHaveBeenCalled();
    expect(confirmarMeuCadastroMock).toHaveBeenCalledTimes(1);
    expect(toastSuccessMock).toHaveBeenCalledWith("Endereço salvo.");
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("modo conferência exibe <dl> próprio (inclusive badge Exterior), permite confirmar ou ajustar inline", async () => {
    const onOpenChange = vi.fn();
    const resumo: ResumoCadastroDinamico = {
      modo: "adulto",
      lacunas: [],
      precisaConfirmar: true,
      gruposParaConferir: ["endereco", "whatsapp", "bio"],
    };

    const m = montar(
      <CadastroDinamicoModal
        open
        onOpenChange={onOpenChange}
        resumo={resumo}
        dadosIniciais={dadosAdulto({ endereco: ENDERECO_EXTERIOR })}
        perfilHref="/perfil"
      />
    );
    desmontarAtual = m.desmontar;

    const dialog = document.body.querySelector(MODAL_SEL) as HTMLElement;
    expect(dialog.textContent).toContain("Confira seu cadastro");
    expect(dialog.textContent).toContain("Toronto, Canadá");
    expect(dialog.textContent).toContain("Exterior");
    expect(dialog.textContent).toContain("Está tudo certo, confirmar");
    expect(dialog.querySelector('input[name="cdm_whatsapp"]')).toBeNull();

    // Abre ajuste inline apenas em WhatsApp
    const botoesAjustar = [...dialog.querySelectorAll("button")].filter((b) =>
      b.textContent?.includes("Ajustar")
    );
    expect(botoesAjustar.length).toBe(3);
    act(() => clicar(botoesAjustar[1]));

    const inputWa = dialog.querySelector('input[name="cdm_whatsapp"]') as HTMLInputElement;
    expect(inputWa).not.toBeNull();
    expect(dialog.textContent).toContain("Salvar ajustes e confirmar");

    act(() => digitar(inputWa, "11991234567"));
    act(() => submeter(dialog.querySelector("form") as HTMLFormElement));
    await assentar();

    expect(salvarMeuEnderecoCivilMock).not.toHaveBeenCalled();
    expect(updateMeuPerfilMock).toHaveBeenCalledTimes(1);
    const perfilFd = updateMeuPerfilMock.mock.calls[0][0] as FormData;
    expect(perfilFd.get("whatsapp")).toBe("(11) 99123-4567");
    expect(perfilFd.has("bio")).toBe(false);
    expect(confirmarMeuCadastroMock).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("submit multi-grupo adulto executa em sequência, preserva campos irmãos do mentor e nunca vaza cidade/uf para updateMeuPerfil", async () => {
    const onOpenChange = vi.fn();
    const resumo: ResumoCadastroDinamico = {
      modo: "adulto",
      lacunas: [
        { id: "endereco", rotulo: "Endereço", prioritaria: true },
        { id: "whatsapp", rotulo: "WhatsApp", prioritaria: true },
        { id: "disponibilidade", rotulo: "Disponibilidade", prioritaria: true },
      ],
      precisaConfirmar: false,
      gruposParaConferir: ["foto", "bio", "dados_pessoais"],
    };

    const m = montar(
      <CadastroDinamicoModal
        open
        onOpenChange={onOpenChange}
        resumo={resumo}
        dadosIniciais={dadosAdulto({
          endereco: ENDERECO_BR,
          whatsapp: null,
          disponibilidade: { celulas: [{ dia: "ter", periodo: "manha" }] },
        })}
        perfilHref="/perfil"
      />
    );
    desmontarAtual = m.desmontar;

    const dialog = document.body.querySelector(MODAL_SEL) as HTMLElement;
    const inputWa = dialog.querySelector('input[name="cdm_whatsapp"]') as HTMLInputElement;
    act(() => digitar(inputWa, "11988887777"));

    act(() => submeter(dialog.querySelector("form") as HTMLFormElement));
    await assentar();

    expect(salvarMeuEnderecoCivilMock).toHaveBeenCalledTimes(1);
    expect(updateMeuPerfilMock).toHaveBeenCalledTimes(1);
    const perfilFd = updateMeuPerfilMock.mock.calls[0][0] as FormData;
    expect(perfilFd.get("whatsapp")).toBe("(11) 98888-7777");
    expect(perfilFd.get("experiencia_previa")).toBe("Experiência prévia preservada");
    expect(perfilFd.get("formacao_externa")).toBe("Formação externa preservada");
    expect(perfilFd.has("cidade")).toBe(false);
    expect(perfilFd.has("uf")).toBe(false);
    expect(confirmarMeuCadastroMock).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("submit multi-grupo jovem chama salvarDisponibilidadeJovem e salvarFichaJovem sem chamar updateMeuPerfil", async () => {
    const onOpenChange = vi.fn();
    const resumo: ResumoCadastroDinamico = {
      modo: "jovem",
      lacunas: [
        { id: "disponibilidade", rotulo: "Disponibilidade", prioritaria: true },
        { id: "dados_pessoais", rotulo: "Ficha do programa", prioritaria: false },
      ],
      precisaConfirmar: true,
      gruposParaConferir: ["endereco", "whatsapp", "foto", "bio"],
    };

    const m = montar(
      <CadastroDinamicoModal
        open
        onOpenChange={onOpenChange}
        resumo={resumo}
        dadosIniciais={dadosJovem({
          disponibilidade: { celulas: [{ dia: "qua", periodo: "tarde" }] },
          escolaridade: "medio",
        })}
        perfilHref="/jovem/perfil"
      />
    );
    desmontarAtual = m.desmontar;

    const dialog = document.body.querySelector(MODAL_SEL) as HTMLElement;
    expect(dialog.querySelector('a[href="/jovem/perfil"]')).not.toBeNull();
    act(() => {
      digitar(
        dialog.querySelector('textarea[name="cdm_objetivos"]') as HTMLTextAreaElement,
        "Entrar na universidade"
      );
      digitar(
        dialog.querySelector('textarea[name="cdm_motivacao_jovem"]') as HTMLTextAreaElement,
        "Aprender com meu mentor"
      );
    });

    act(() => submeter(dialog.querySelector("form") as HTMLFormElement));
    await assentar();

    expect(updateMeuPerfilMock).not.toHaveBeenCalled();
    expect(salvarDisponibilidadeJovemMock).toHaveBeenCalledWith({
      celulas: [{ dia: "qua", periodo: "tarde" }],
    });
    expect(salvarFichaJovemMock).toHaveBeenCalledTimes(1);
    const fichaFd = salvarFichaJovemMock.mock.calls[0][0] as FormData;
    expect(fichaFd.get("objetivos")).toBe("Entrar na universidade");
    expect(fichaFd.get("motivacao")).toBe("Aprender com meu mentor");
    expect(confirmarMeuCadastroMock).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("erro parcial exibe role=alert, mantém modal aberto, faz router.refresh() do grupo já salvo e não confirma", async () => {
    const onOpenChange = vi.fn();
    updateMeuPerfilMock.mockResolvedValueOnce({
      error: "Confira o WhatsApp: use DDD e o número completo.",
    });

    const resumo: ResumoCadastroDinamico = {
      modo: "adulto",
      lacunas: [
        { id: "endereco", rotulo: "Endereço", prioritaria: true },
        { id: "whatsapp", rotulo: "WhatsApp", prioritaria: true },
      ],
      precisaConfirmar: true,
      gruposParaConferir: ["bio"],
    };

    const m = montar(
      <CadastroDinamicoModal
        open
        onOpenChange={onOpenChange}
        resumo={resumo}
        dadosIniciais={dadosAdulto({ endereco: ENDERECO_BR, whatsapp: null })}
        perfilHref="/perfil"
      />
    );
    desmontarAtual = m.desmontar;

    const dialog = document.body.querySelector(MODAL_SEL) as HTMLElement;
    act(() => submeter(dialog.querySelector("form") as HTMLFormElement));
    await assentar();

    const alerta = dialog.querySelector('[role="alert"]');
    expect(alerta?.textContent).toContain(
      "Confira o WhatsApp: use DDD e o número completo."
    );
    expect(salvarMeuEnderecoCivilMock).toHaveBeenCalledTimes(1);
    expect(confirmarMeuCadastroMock).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    // Reflete o endereço que já foi persistido antes do erro no WhatsApp
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("P1#2: submit parcial deixando WhatsApp/bio vazios salva sem chamar confirmarMeuCadastro", async () => {
    const onOpenChange = vi.fn();
    const resumo: ResumoCadastroDinamico = {
      modo: "adulto",
      lacunas: [
        { id: "whatsapp", rotulo: "WhatsApp", prioritaria: true },
        { id: "bio", rotulo: "Sobre você", prioritaria: false },
      ],
      precisaConfirmar: true,
      gruposParaConferir: ["endereco", "foto", "dados_pessoais"],
    };

    const m = montar(
      <CadastroDinamicoModal
        open
        onOpenChange={onOpenChange}
        resumo={resumo}
        dadosIniciais={dadosAdulto({
          endereco: ENDERECO_BR,
          whatsapp: null,
          bio: null,
        })}
        perfilHref="/perfil"
      />
    );
    desmontarAtual = m.desmontar;

    const dialog = document.body.querySelector(MODAL_SEL) as HTMLElement;
    // Preenche apenas WhatsApp e deixa Bio vazia
    act(() => {
      digitar(
        dialog.querySelector('input[name="cdm_whatsapp"]') as HTMLInputElement,
        "11988887777"
      );
    });

    act(() => submeter(dialog.querySelector("form") as HTMLFormElement));
    await assentar();

    expect(updateMeuPerfilMock).toHaveBeenCalledTimes(1);
    expect(confirmarMeuCadastroMock).not.toHaveBeenCalled();
    expect(toastSuccessMock).toHaveBeenCalledWith("Cadastro atualizado.");
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("P1#2: submit adulto fechando todas as lacunas chama confirmarMeuCadastro", async () => {
    const onOpenChange = vi.fn();
    const resumo: ResumoCadastroDinamico = {
      modo: "adulto",
      lacunas: [
        { id: "whatsapp", rotulo: "WhatsApp", prioritaria: true },
        { id: "bio", rotulo: "Sobre você", prioritaria: false },
      ],
      precisaConfirmar: true,
      gruposParaConferir: ["endereco", "foto", "dados_pessoais"],
    };

    const m = montar(
      <CadastroDinamicoModal
        open
        onOpenChange={onOpenChange}
        resumo={resumo}
        dadosIniciais={dadosAdulto({
          endereco: ENDERECO_BR,
          whatsapp: null,
          bio: null,
        })}
        perfilHref="/perfil"
      />
    );
    desmontarAtual = m.desmontar;

    const dialog = document.body.querySelector(MODAL_SEL) as HTMLElement;
    act(() => {
      digitar(
        dialog.querySelector('input[name="cdm_whatsapp"]') as HTMLInputElement,
        "11988887777"
      );
      digitar(
        dialog.querySelector('textarea[name="cdm_bio"]') as HTMLTextAreaElement,
        "Mentora voluntária desde 2025."
      );
    });

    act(() => submeter(dialog.querySelector("form") as HTMLFormElement));
    await assentar();

    expect(updateMeuPerfilMock).toHaveBeenCalledTimes(1);
    expect(confirmarMeuCadastroMock).toHaveBeenCalledTimes(1);
    expect(toastSuccessMock).toHaveBeenCalledWith("Cadastro atualizado.");
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("P1#2: submit jovem deixando escolaridade ou disponibilidade vazias salva sem chamar confirmarMeuCadastro", async () => {
    const onOpenChange = vi.fn();
    const resumo: ResumoCadastroDinamico = {
      modo: "jovem",
      lacunas: [
        { id: "disponibilidade", rotulo: "Disponibilidade", prioritaria: true },
        { id: "dados_pessoais", rotulo: "Ficha do programa", prioritaria: false },
      ],
      precisaConfirmar: true,
      gruposParaConferir: ["endereco", "whatsapp", "foto", "bio"],
    };

    const m = montar(
      <CadastroDinamicoModal
        open
        onOpenChange={onOpenChange}
        resumo={resumo}
        dadosIniciais={dadosJovem({
          disponibilidade: null,
          escolaridade: null,
        })}
        perfilHref="/jovem/perfil"
      />
    );
    desmontarAtual = m.desmontar;

    const dialog = document.body.querySelector(MODAL_SEL) as HTMLElement;
    act(() => {
      digitar(
        dialog.querySelector('textarea[name="cdm_objetivos"]') as HTMLTextAreaElement,
        "Entrar na universidade"
      );
      digitar(
        dialog.querySelector('textarea[name="cdm_motivacao_jovem"]') as HTMLTextAreaElement,
        "Aprender com meu mentor"
      );
    });

    act(() => submeter(dialog.querySelector("form") as HTMLFormElement));
    await assentar();

    expect(salvarDisponibilidadeJovemMock).toHaveBeenCalledTimes(1);
    expect(salvarFichaJovemMock).toHaveBeenCalledTimes(1);
    expect(confirmarMeuCadastroMock).not.toHaveBeenCalled();
    expect(toastSuccessMock).toHaveBeenCalledWith("Cadastro atualizado.");
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("P1#2: submit de dados pessoais adulto sem consentimento LGPD ou preferência de par não confirma", async () => {
    const onOpenChange = vi.fn();
    const resumo: ResumoCadastroDinamico = {
      modo: "adulto",
      lacunas: [
        { id: "dados_pessoais", rotulo: "Dados pessoais", prioritaria: false },
      ],
      precisaConfirmar: true,
      gruposParaConferir: ["endereco", "whatsapp", "foto", "bio"],
    };

    const m = montar(
      <CadastroDinamicoModal
        open
        onOpenChange={onOpenChange}
        resumo={resumo}
        dadosIniciais={dadosAdulto({
          endereco: ENDERECO_BR,
          ehMentor: true,
          prefGeneroPar: null,
          consentLgpdEm: null,
        })}
        perfilHref="/perfil"
      />
    );
    desmontarAtual = m.desmontar;

    const dialog = document.body.querySelector(MODAL_SEL) as HTMLElement;
    act(() => submeter(dialog.querySelector("form") as HTMLFormElement));
    await assentar();

    expect(updateMeuPerfilMock).toHaveBeenCalledTimes(1);
    expect(confirmarMeuCadastroMock).not.toHaveBeenCalled();
    expect(toastSuccessMock).toHaveBeenCalledWith("Cadastro atualizado.");
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });
});

describe("HomeDestaquesCadastro — abertura pelo card e não-montagem quando completo", () => {
  it("abre o CadastroDinamicoModal ao clicar no card dinâmico do carrossel", () => {
    const resumo: ResumoCadastroDinamico = {
      modo: "jovem",
      lacunas: [{ id: "endereco", rotulo: "Endereço", prioritaria: true }],
      precisaConfirmar: false,
      gruposParaConferir: ["whatsapp"],
    };
    const { itens } = montarDestaques({
      superficie: "jovem",
      cadastroDinamico: resumo,
    });

    const m = montar(
      <HomeDestaquesCadastro
        itens={itens}
        superficie="jovem"
        cadastroDinamico={resumo}
        dadosCadastroDinamico={dadosJovem({ endereco: null })}
        perfilHref="/jovem/perfil"
      />
    );
    desmontarAtual = m.desmontar;

    // Modal começa fechado
    expect(document.body.querySelector(MODAL_SEL)).toBeNull();

    const btnCard = m.alvo.querySelector(
      'button[aria-label="Complete seu endereço: Preencher agora"]'
    );
    expect(btnCard).not.toBeNull();
    act(() => clicar(btnCard!));

    const dialog = document.body.querySelector(MODAL_SEL);
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain("Complete seu endereço");
    expect(dialog?.querySelector('input[name="end_cep"]')).not.toBeNull();
  });

  it("não monta o modal quando não há lacunas nem conferência pendente", () => {
    const resumoCompleto: ResumoCadastroDinamico = {
      modo: "adulto",
      lacunas: [],
      precisaConfirmar: false,
      gruposParaConferir: ["endereco", "whatsapp"],
    };
    const { itens } = montarDestaques({
      superficie: "equipe",
      termoPendente: true,
      cadastroDinamico: resumoCompleto,
    });

    const m = montar(
      <HomeDestaquesCadastro
        itens={itens}
        superficie="equipe"
        cadastroDinamico={resumoCompleto}
        dadosCadastroDinamico={dadosAdulto({ endereco: ENDERECO_BR })}
        perfilHref="/perfil"
      />
    );
    desmontarAtual = m.desmontar;

    expect(document.body.querySelector(MODAL_ROOT_SEL)).toBeNull();
    expect(document.body.querySelector(MODAL_SEL)).toBeNull();
    expect(m.alvo.textContent).toContain("Assine o termo de adesão");
  });

  it("P2#1: filtrarResumoCadastroPorCampanha remove disponibilidade de lacunas e conferência e zera precisaConfirmar quando não sobra grupo", () => {
    const soDispConferir: ResumoCadastroDinamico = {
      modo: "adulto",
      lacunas: [],
      precisaConfirmar: true,
      gruposParaConferir: ["disponibilidade"],
    };
    expect(filtrarResumoCadastroPorCampanha(soDispConferir, true)).toEqual({
      modo: "adulto",
      lacunas: [],
      precisaConfirmar: false,
      gruposParaConferir: [],
    });

    const misto: ResumoCadastroDinamico = {
      modo: "adulto",
      lacunas: [
        { id: "endereco", rotulo: "Endereço", prioritaria: true },
        { id: "disponibilidade", rotulo: "Disponibilidade", prioritaria: true },
      ],
      precisaConfirmar: true,
      gruposParaConferir: ["disponibilidade", "whatsapp"],
    };
    expect(filtrarResumoCadastroPorCampanha(misto, true)).toEqual({
      modo: "adulto",
      lacunas: [{ id: "endereco", rotulo: "Endereço", prioritaria: true }],
      precisaConfirmar: true,
      gruposParaConferir: ["whatsapp"],
    });
    expect(filtrarResumoCadastroPorCampanha(misto, false)).toBe(misto);
  });

  it("P2#1: HomeDestaques com campanha absorvendo disponibilidade remove o editor de horários do modal quando há outras lacunas", () => {
    const resumo: ResumoCadastroDinamico = {
      modo: "adulto",
      lacunas: [
        { id: "endereco", rotulo: "Endereço", prioritaria: true },
        { id: "disponibilidade", rotulo: "Disponibilidade", prioritaria: true },
      ],
      precisaConfirmar: false,
      gruposParaConferir: ["whatsapp", "foto", "bio", "dados_pessoais"],
    };

    const m = montar(
      <HomeDestaques
        superficie="equipe"
        campanha={<div>Banner da campanha</div>}
        campanhaMeta={{ ativa: true, absorveDisponibilidade: true }}
        cadastroDinamico={resumo}
        dadosCadastroDinamico={dadosAdulto({
          endereco: null,
          disponibilidade: null,
        })}
      />
    );
    desmontarAtual = m.desmontar;

    const btnCard = m.alvo.querySelector(
      'button[aria-label="Complete seu endereço: Preencher agora"]'
    );
    expect(btnCard).not.toBeNull();
    act(() => clicar(btnCard!));

    const dialog = document.body.querySelector(MODAL_SEL);
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain("Complete seu endereço");
    expect(dialog?.querySelector('input[name="end_cep"]')).not.toBeNull();
    expect(dialog?.querySelector('input[name="disponibilidade"]')).toBeNull();
  });

  it("P2#1: HomeDestaques não monta o modal quando disponibilidade era a única lacuna absorvida pela campanha", () => {
    const resumoSoDisp: ResumoCadastroDinamico = {
      modo: "adulto",
      lacunas: [
        { id: "disponibilidade", rotulo: "Disponibilidade", prioritaria: true },
      ],
      precisaConfirmar: false,
      gruposParaConferir: ["endereco", "whatsapp"],
    };

    const m = montar(
      <HomeDestaques
        superficie="equipe"
        campanha={<div>Banner da campanha</div>}
        campanhaMeta={{ ativa: true, absorveDisponibilidade: true }}
        cadastroDinamico={resumoSoDisp}
        dadosCadastroDinamico={dadosAdulto({
          endereco: ENDERECO_BR,
          disponibilidade: null,
        })}
      />
    );
    desmontarAtual = m.desmontar;

    expect(m.alvo.textContent).toContain("Banner da campanha");
    expect(
      m.alvo.querySelector('button[aria-label*="Marque seus horários livres"]')
    ).toBeNull();
    expect(document.body.querySelector(MODAL_ROOT_SEL)).toBeNull();
    expect(document.body.querySelector(MODAL_SEL)).toBeNull();
  });

  it("P2#1: HomeDestaques em coordenação preserva disponibilidade no modal mesmo com campanhaMeta ativa", () => {
    const resumo: ResumoCadastroDinamico = {
      modo: "adulto",
      lacunas: [
        { id: "endereco", rotulo: "Endereço", prioritaria: true },
        { id: "disponibilidade", rotulo: "Disponibilidade", prioritaria: true },
      ],
      precisaConfirmar: false,
      gruposParaConferir: ["whatsapp"],
    };

    const m = montar(
      <HomeDestaques
        superficie="coordenacao"
        campanhaMeta={{ ativa: true, absorveDisponibilidade: true }}
        cadastroDinamico={resumo}
        dadosCadastroDinamico={dadosAdulto({
          endereco: null,
          disponibilidade: null,
        })}
      />
    );
    desmontarAtual = m.desmontar;

    const btnCard = m.alvo.querySelector(
      'button[aria-label="Complete seu cadastro: Completar agora"]'
    );
    expect(btnCard).not.toBeNull();
    act(() => clicar(btnCard!));

    const dialog = document.body.querySelector(MODAL_SEL);
    expect(dialog).not.toBeNull();
    expect(dialog?.querySelector('input[name="end_cep"]')).not.toBeNull();
    expect(dialog?.querySelector('input[name="disponibilidade"]')).not.toBeNull();
  });

  it("P2#1: HomeDestaquesCadastro respeita guarda defensiva campanhaAbsorveDisponibilidade na superfície jovem", () => {
    const resumoSoDisp: ResumoCadastroDinamico = {
      modo: "jovem",
      lacunas: [
        { id: "disponibilidade", rotulo: "Disponibilidade", prioritaria: true },
      ],
      precisaConfirmar: false,
      gruposParaConferir: ["endereco", "whatsapp"],
    };
    const { itens } = montarDestaques({
      superficie: "jovem",
      termoPendente: true,
      campanha: { ativa: true, absorveDisponibilidade: true },
      cadastroDinamico: resumoSoDisp,
    });

    const m = montar(
      <HomeDestaquesCadastro
        itens={itens}
        superficie="jovem"
        cadastroDinamico={resumoSoDisp}
        dadosCadastroDinamico={dadosJovem({ disponibilidade: null })}
        campanhaAbsorveDisponibilidade
        perfilHref="/jovem/perfil"
      />
    );
    desmontarAtual = m.desmontar;

    expect(document.body.querySelector(MODAL_ROOT_SEL)).toBeNull();
    expect(document.body.querySelector(MODAL_SEL)).toBeNull();
  });

  it("FormSurface no mobile abre Sheet com handle e botão Fechar oculto; no desktop abre Dialog", () => {
    const resumo: ResumoCadastroDinamico = {
      modo: "adulto",
      lacunas: [],
      precisaConfirmar: true,
      gruposParaConferir: ["whatsapp"],
    };

    // Mobile (default matchMedia = false -> Sheet)
    const mMob = montar(
      <CadastroDinamicoModal
        open
        onOpenChange={vi.fn()}
        resumo={resumo}
        dadosIniciais={dadosAdulto()}
        perfilHref="/perfil"
      />
    );
    desmontarAtual = mMob.desmontar;
    const sheet = document.body.querySelector('[data-slot="sheet-content"]') as HTMLElement;
    expect(sheet).not.toBeNull();
    // a alça agora é do próprio sheet (fatia C — arrastável, com data-slot
    // canônico); antes era um div solto da FormSurface com bg-border
    expect(sheet.querySelector('[data-slot="sheet-handle"]')).not.toBeNull();
    const btnFecharMob = [...sheet.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Fechar"
    );
    expect(btnFecharMob?.className).toContain("hidden");
    expect(btnFecharMob?.className).toContain("sm:inline-flex");
    mMob.desmontar();
    desmontarAtual = null;

    // Desktop (matchMedia = true -> Dialog)
    const origMatchMedia = window.matchMedia;
    window.matchMedia = ((q: string) => ({
      matches: q.includes("min-width: 768px"),
      media: q,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
    try {
      const mDesk = montar(
        <CadastroDinamicoModal
          open
          onOpenChange={vi.fn()}
          resumo={resumo}
          dadosIniciais={dadosAdulto()}
          perfilHref="/perfil"
        />
      );
      desmontarAtual = mDesk.desmontar;
      expect(
        document.body.querySelector('[data-slot="dialog-content"]')
      ).not.toBeNull();
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });
});
