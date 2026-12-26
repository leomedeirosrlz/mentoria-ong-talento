// @vitest-environment jsdom

// "Registrar" do mentor abre sempre o formulário, e salvar devolve a pessoa
// pra tela de onde saiu (o salvar não roda na demo, então é aqui que se cobre).

import { describe, expect, it, vi } from "vitest";

const replace = vi.fn();
let formulario: { irParaAposSalvar?: string; onEncadear?: (id: string) => void } = {};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), back: vi.fn() }),
  usePathname: () => "/duplas",
  useSearchParams: () => new URLSearchParams("turma=T2"),
}));
vi.mock("@/components/registro-form", () => ({
  RegistroForm: (props: typeof formulario) => {
    formulario = props;
    return null;
  },
}));

import { LinkRegistrar } from "@/components/registro-link";
import { RegistroPagina } from "@/components/registro-pagina";
import { montar } from "./dom";

const pagina = (de: string | null) => (
  <RegistroPagina
    encontroId="e1"
    duplaId="d1"
    de={de}
    evento={null}
    trilha="dpp"
    combinadosPendentes={[]}
    proximosRegistros={[]}
    cobertura={null}
    origem="novo"
    guia={{ jovem: "Ana", registros: 0 }}
  />
);

describe("registrar o encontro", () => {
  it("o botão leva ao formulário levando a tela atual", () => {
    const { alvo } = montar(
      <LinkRegistrar duplaId="d1" encontroId="e1">
        Registrar
      </LinkRegistrar>
    );
    expect(alvo.querySelector("a")?.getAttribute("href")).toBe(
      "/duplas/d1/registrar/e1?de=%2Fduplas%3Fturma%3DT2"
    );
  });

  it("depois de salvar volta pra origem e o próximo pendente não a perde", () => {
    montar(pagina("/duplas?turma=T2"));
    expect(formulario.irParaAposSalvar).toBe("/duplas?turma=T2");
    formulario.onEncadear!("e2");
    expect(replace).toHaveBeenLastCalledWith(
      "/duplas/d1/registrar/e2?de=%2Fduplas%3Fturma%3DT2"
    );
  });

  it("sem origem, cai na ficha com o encontro aberto", () => {
    montar(pagina(null));
    expect(formulario.irParaAposSalvar).toBe("/duplas/d1?aba=encontros#registrar-e1");
  });
});
