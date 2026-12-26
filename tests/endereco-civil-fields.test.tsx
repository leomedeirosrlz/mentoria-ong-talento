// @vitest-environment jsdom

// Spec 035/F2 — contrato do bloco extraído: ViaCEP continua conveniência
// editável no Brasil; no exterior o formulário dispensa CEP/UF sem disparar
// consulta brasileira e sem perder o rascunho ao alternar.

import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const buscarCepMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/actions-endereco", () => ({
  buscarCep: buscarCepMock,
}));

import { EnderecoCivilFields } from "@/components/endereco-civil-fields";
import { assentar, clicar, digitar, montar } from "./dom";

function campo(alvo: ParentNode, nome: string): HTMLInputElement {
  const el = alvo.querySelector<HTMLInputElement>(`[name="${nome}"]`);
  if (!el) throw new Error(`campo ${nome} não achado`);
  return el;
}

function montarEndereco(props?: React.ComponentProps<typeof EnderecoCivilFields>) {
  return montar(
    <form>
      <div className="grid gap-4 sm:grid-cols-2">
        <EnderecoCivilFields {...props} />
      </div>
    </form>
  );
}

function alternarExterior(alvo: ParentNode) {
  const linha = [...alvo.querySelectorAll("label")].find((l) =>
    l.textContent?.includes("Moro fora do Brasil")
  );
  if (!linha) throw new Error("toggle do exterior não achado");
  const caixa = linha.querySelector('[role="checkbox"]');
  if (!caixa) throw new Error("checkbox do exterior não achado");
  clicar(caixa);
}

beforeEach(() => {
  buscarCepMock.mockReset();
  buscarCepMock.mockResolvedValue({ kind: "erro" });
});

describe("EnderecoCivilFields no Brasil", () => {
  it("ViaCEP preenche o endereço e os campos continuam editáveis", async () => {
    buscarCepMock.mockResolvedValue({
      kind: "ok",
      endereco: {
        logradouro: "Avenida Paulista",
        bairro: "Bela Vista",
        cidade: "São Paulo",
        uf: "SP",
      },
    });
    const { alvo, desmontar } = montarEndereco();

    act(() => digitar(campo(alvo, "cep"), "01310-100"));
    await assentar();

    expect(buscarCepMock).toHaveBeenCalledWith("01310100");
    expect(campo(alvo, "logradouro").value).toBe("Avenida Paulista");
    expect(campo(alvo, "bairro").value).toBe("Bela Vista");
    expect(campo(alvo, "cidade").value).toBe("São Paulo");
    expect(campo(alvo, "uf").value).toBe("SP");
    expect(alvo.textContent).toContain("Endereço preenchido");

    act(() => digitar(campo(alvo, "logradouro"), "Rua ajustada manualmente"));
    expect(campo(alvo, "logradouro").value).toBe("Rua ajustada manualmente");
    desmontar();
  });

  it("resposta atrasada do ViaCEP não apaga o que a pessoa já digitou", async () => {
    let responder: (r: unknown) => void = () => {};
    buscarCepMock.mockReturnValue(new Promise((ok) => (responder = ok)));
    const { alvo, desmontar } = montarEndereco();

    act(() => digitar(campo(alvo, "cep"), "01001-000"));
    act(() => digitar(campo(alvo, "logradouro"), "Rua do Jovem"));
    responder({
      kind: "ok",
      endereco: { logradouro: "Praça da Sé", bairro: "Sé", cidade: "São Paulo", uf: "SP" },
    });
    await assentar();

    expect(campo(alvo, "logradouro").value).toBe("Rua do Jovem");
    // o que ficou em branco a busca completa
    expect(campo(alvo, "bairro").value).toBe("Sé");
    expect(campo(alvo, "cidade").value).toBe("São Paulo");
    desmontar();
  });

  it("trocar o CEP troca o endereço que já estava salvo", async () => {
    buscarCepMock.mockResolvedValue({
      kind: "ok",
      endereco: { logradouro: "Praça da Sé", bairro: "Sé", cidade: "São Paulo", uf: "SP" },
    });
    const { alvo, desmontar } = montarEndereco({
      defaults: { cep: "01310100", logradouro: "Avenida Paulista", numero: "10", complemento: "", bairro: "Bela Vista", cidade: "São Paulo", uf: "SP" },
    });

    act(() => digitar(campo(alvo, "cep"), "01001-000"));
    await assentar();

    expect(campo(alvo, "logradouro").value).toBe("Praça da Sé");
    expect(campo(alvo, "bairro").value).toBe("Sé");
    desmontar();
  });

  it.each([
    { resposta: { kind: "erro" }, status: "Não deu pra consultar o ViaCEP" },
    { resposta: { kind: "nao_encontrado" }, status: "CEP não encontrado" },
  ])("fallback manual quando o ViaCEP devolve $resposta.kind", async ({ resposta, status }) => {
    buscarCepMock.mockResolvedValue(resposta);
    const { alvo, desmontar } = montarEndereco();
    const form = alvo.querySelector("form")!;

    act(() => digitar(campo(alvo, "cep"), "01310-100"));
    await assentar();

    expect(alvo.textContent).toContain(status);
    for (const nome of ["logradouro", "numero", "complemento", "bairro", "cidade", "uf"]) {
      expect(campo(alvo, nome).disabled).toBe(false);
    }

    act(() => digitar(campo(alvo, "logradouro"), "Rua Vergueiro"));
    act(() => digitar(campo(alvo, "numero"), "1200"));
    act(() => digitar(campo(alvo, "bairro"), "Liberdade"));
    act(() => digitar(campo(alvo, "cidade"), "São Paulo"));
    act(() => digitar(campo(alvo, "uf"), "sp"));

    const fd = new FormData(form);
    expect(fd.get("logradouro")).toBe("Rua Vergueiro");
    expect(fd.get("numero")).toBe("1200");
    expect(fd.get("bairro")).toBe("Liberdade");
    expect(fd.get("cidade")).toBe("São Paulo");
    expect(fd.get("uf")).toBe("SP");
    desmontar();
  });
});

describe("EnderecoCivilFields no exterior", () => {
  it("toggle esconde CEP/UF, não consulta ViaCEP e posta sem_cep_br", async () => {
    const { alvo, desmontar } = montarEndereco();
    const form = alvo.querySelector("form")!;

    act(() => alternarExterior(alvo));
    await assentar();

    expect(alvo.querySelector('[name="cep"]')).toBeNull();
    expect(alvo.querySelector('[name="uf"]')).toBeNull();
    expect(alvo.querySelector('[name="numero"]')).toBeNull();
    expect(alvo.querySelector('[name="bairro"]')).toBeNull();
    expect(alvo.textContent).toContain("Cidade e país");
    expect(alvo.textContent).toContain("Usado apenas para estatísticas do programa.");
    expect(alvo.querySelector('[name="logradouro"]')).toBeNull();
    expect(alvo.querySelector('[name="complemento"]')).toBeNull();

    act(() => digitar(campo(alvo, "cidade"), "Toronto, Canadá"));

    const fd = new FormData(form);
    expect(fd.get("sem_cep_br")).toBe("1");
    expect(fd.get("cep")).toBeNull();
    expect(fd.get("uf")).toBeNull();
    expect(fd.get("logradouro")).toBeNull();
    expect(fd.get("complemento")).toBeNull();
    expect(fd.get("cidade")).toBe("Toronto, Canadá");
    expect(buscarCepMock).not.toHaveBeenCalled();
    desmontar();
  });

  it("alternar de volta preserva rua, cidade/país e complemento digitados", async () => {
    const { alvo, desmontar } = montarEndereco();

    act(() => alternarExterior(alvo));
    await assentar();
    act(() => digitar(campo(alvo, "cidade"), "Madrid, Espanha"));

    act(() => alternarExterior(alvo));
    await assentar();

    expect(campo(alvo, "cep").value).toBe("");
    expect(campo(alvo, "uf").value).toBe("");
    expect(campo(alvo, "logradouro").value).toBe("");
    expect(campo(alvo, "complemento").value).toBe("");
    expect(campo(alvo, "cidade").value).toBe("Madrid, Espanha");
    expect(buscarCepMock).not.toHaveBeenCalled();
    desmontar();
  });

  it("permitirExterior=false oculta o toggle para fluxos que ainda não aceitam exterior", () => {
    const { alvo, desmontar } = montarEndereco({ permitirExterior: false });

    expect(alvo.textContent).not.toContain("Moro fora do Brasil");
    expect(alvo.querySelector('[name="cep"]')).not.toBeNull();
    desmontar();
  });
});
