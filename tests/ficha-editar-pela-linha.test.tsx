// @vitest-environment jsdom

import { act } from "react";
import { describe, expect, it, vi } from "vitest";

const salvar = vi.hoisted(() => vi.fn());
vi.mock("@/lib/actions", () => ({
  updateMentorado: salvar,
  deleteMentorado: vi.fn(),
  marcarSaidaMentorado: vi.fn(),
}));
vi.mock("@/lib/actions-convite", () => ({ convidarAcesso: vi.fn() }));
vi.mock("@/lib/actions-endereco", () => ({ buscarCep: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock("@/components/documento-pessoa", () => ({ DocumentoPessoa: () => null }));
vi.mock("@/components/assinaturas-pessoa", () => ({ AssinaturasPessoa: () => null }));
vi.mock("@/components/saida-mentorado-dialog", () => ({ SaidaMentoradoDialog: () => null }));
vi.mock("@/components/promover-mentor-dialog", () => ({ PromoverMentorDialog: () => null }));

import { MentoradoActions } from "@/components/mentorado-actions";
import { LinhaDaFicha } from "@/components/pessoa-dados";
import type { Mentorado } from "@/lib/types";
import { assentar, botao, clicar, digitar, esperar, montar } from "./dom";

const civis = {
  nome_civil: "Ana Civil",
  rg: "12.345.678-9",
  cpf: "52998224725",
  data_nascimento: "2008-05-10",
  endereco: {
  logradouro: "Rua A",
  numero: "10",
  complemento: null,
  bairro: "Centro",
  cidade: "São Paulo",
  uf: "SP",
  cep: "01504001",
  },
};

const jovem = {
  id: "j1",
  nome: "Ana Beatriz",
  nome_social: "Bia",
  whatsapp: "5511988887777",
  email: "ana@exemplo.com",
  data_nascimento: "2008-05-10",
  genero: "mulher_cis",
  cor_raca: "parda",
  cidade: "São Paulo",
  uf: "SP",
  ong_origem: "ONG Ponte",
  origem: "Escola",
  escolaridade: "medio_cursando",
  disponibilidade: { seg: ["18"] },
  interesses: ["Música"],
  objetivos: "Primeiro emprego",
  motivacao: "Aprender",
  pref_genero_par: "indiferente",
  dados_civis: civis,
  responsavel: { ...civis, nome_civil: "Maria Civil", parentesco: "Mãe" },
} as unknown as Mentorado;

describe("linha da ficha", () => {
  it("abre o formulário inteiro e salva todos os campos com o valor atual", async () => {
    salvar.mockResolvedValue({ ok: true });
    const { desmontar, alvo } = montar(
      <>
        <ul>
          <LinhaDaFicha
            pessoaId="j1"
            rotulo="Cidade"
            valor="São Paulo"
            editar={{ passo: "Onde vive e origem", campo: "#em_cidade" }}
          />
        </ul>
        <MentoradoActions mentorado={jovem} temDupla={false} />
      </>
    );

    act(() => clicar(alvo.querySelector("li button")!));
    await act(() => new Promise((r) => setTimeout(r, 600)));
    await esperar();
    const cidade = document.querySelector<HTMLInputElement>("#em_cidade")!;
    expect(document.activeElement).toBe(cidade);

    act(() => digitar(cidade, "Santos"));
    act(() => clicar(botao(document.body, "Salvar")));
    await assentar();

    expect(salvar).toHaveBeenCalledTimes(1);
    const fd = salvar.mock.calls[0]![1] as FormData;
    const esperado: Record<string, string> = {
      nome: "Ana Beatriz",
      nome_social: "Bia",
      whatsapp: "(11) 98888-7777",
      email: "ana@exemplo.com",
      data_nascimento: "2008-05-10",
      genero: "mulher_cis",
      cor_raca: "parda",
      cidade: "Santos",
      uf: "SP",
      ong_origem: "ONG Ponte",
      origem: "Escola",
      escolaridade: "medio_cursando",
      objetivos: "Primeiro emprego",
      motivacao: "Aprender",
      pref_genero_par: "indiferente",
      civis_rg: "12.345.678-9",
      resp_nome_civil: "Maria Civil",
      resp_parentesco: "Mãe",
    };
    for (const [k, v] of Object.entries(esperado)) expect([k, fd.get(k)]).toEqual([k, v]);
    expect(JSON.parse(String(fd.get("interesses")))).toEqual(["Música"]);
    expect(JSON.parse(String(fd.get("disponibilidade")))).toEqual({ seg: ["18"] });
    for (const k of ["civis_cpf", "civis_cep", "resp_cpf"]) expect(fd.get(k)).toBeTruthy();
    desmontar();
  });
});
