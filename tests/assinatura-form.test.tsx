// @vitest-environment jsdom

// REALIZA-503 — form do termo: pending espelhado pro rodapé fixo (R13),
// validação em pt-BR sem bolha nativa (R11) e preview vivo acompanhando
// autofill silencioso (R12). DOM mínimo: createRoot + act (ver tests/dom.ts).

import { act } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock("@/lib/actions-endereco", () => ({
  buscarCep: vi.fn(async () => ({ kind: "erro" as const })),
}));

import {
  AssinaturaForm,
  DadosCivisFields,
  type CivisDigitados,
} from "@/components/assinatura-form";
import { PassoTermo } from "@/components/termo-vivo";
import {
  assentar,
  autofiliar,
  clicar,
  desfocar,
  digitar,
  focar,
  montar,
  submeter,
} from "./dom";

const acaoOk = () => vi.fn(async () => ({ ok: true }));

describe("pending espelhado pro rodapé (R13)", () => {
  it("desmontar no meio do submit emite false — o rodapé não fica preso", async () => {
    const onPending = vi.fn();
    // o submit segue voando no unmount — a promise resolve DEPOIS do
    // desmontar: uma transição pendente solta enreda (entangles) o
    // pending de qualquer outra que vier em seguida
    let resolver: (v: { ok: boolean }) => void = () => {};
    const acao = vi.fn(
      () =>
        new Promise<{ ok: boolean }>((r) => {
          resolver = r;
        })
    );
    const { alvo, desmontar } = montar(
      <AssinaturaForm modo="termo" acao={acao} onPendingChange={onPending} />
    );

    act(() => submeter(alvo.querySelector("form")!));
    expect(onPending).toHaveBeenLastCalledWith(true);

    desmontar();
    expect(onPending).toHaveBeenLastCalledWith(false);

    resolver({ ok: true });
    await assentar();
  });

  it("action rejeitada libera o pending e mostra erro em pt-BR", async () => {
    const onPending = vi.fn();
    const acao = vi.fn(async () => {
      throw new Error("rede fora");
    });
    const { alvo } = montar(
      <AssinaturaForm modo="termo" acao={acao} onPendingChange={onPending} />
    );

    act(() => submeter(alvo.querySelector("form")!));
    // o catch da action roda num microtask — drena a rejeição, o setErro
    // e o pending=false da transição
    await assentar();

    expect(onPending).toHaveBeenLastCalledWith(false);
    expect(alvo.querySelector('[role="alert"]')?.textContent).toContain(
      "Tente de novo"
    );
  });
});

describe("validação sem bolha nativa (R11)", () => {
  it("form declara noValidate e o submit mostra o erro da action", async () => {
    const acao = vi.fn(async () => ({
      error: "Informe o nome civil completo (como no documento).",
    }));
    const { alvo } = montar(<AssinaturaForm modo="termo" acao={acao} />);
    const form = alvo.querySelector("form")!;

    expect(form.noValidate).toBe(true);

    act(() => submeter(form));
    await act(async () => {});

    expect(acao).toHaveBeenCalledTimes(1);
    expect(alvo.querySelector('[role="alert"]')?.textContent).toContain(
      "nome civil completo"
    );
  });
});

describe("erro no campo de que a action fala", () => {
  it("marca, foca e põe a mensagem junto do CPF", async () => {
    const acao = vi.fn(async () => ({
      error: "CPF inválido. Confira os dígitos.",
    }));
    const { alvo } = montar(<AssinaturaForm modo="termo" acao={acao} />);

    act(() => submeter(alvo.querySelector("form")!));
    await assentar();

    const cpf = alvo.querySelector<HTMLInputElement>('[name="cpf"]')!;
    expect(cpf.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(cpf);
    expect(cpf.parentElement!.querySelector('[role="alert"]')).not.toBeNull();
    expect(alvo.querySelectorAll('[role="alert"]')).toHaveLength(1);
  });
});

describe("autofill e o termo vivo (R12)", () => {
  it("valor escrito sem evento + blur reemite o retrato", () => {
    const onMudanca = vi.fn();
    const { alvo } = montar(
      <AssinaturaForm modo="termo" acao={acaoOk()} onMudanca={onMudanca} />
    );
    const rg = alvo.querySelector<HTMLInputElement>('[name="rg"]')!;

    // autofill: escreve no DOM e não dispara change nenhum
    autofiliar(rg, "12.345.678-9");
    act(() => desfocar(rg));

    const ultimo = onMudanca.mock.calls.at(-1)?.[0] as CivisDigitados;
    expect(ultimo.rg).toBe("12.345.678-9");
  });

  it("documento vivo interpola o que o autofill trouxe", () => {
    const { alvo } = montar(
      <PassoTermo doc="mentorando" dados={null} acao={acaoOk()} formId="f1" />
    );
    const nome = alvo.querySelector<HTMLInputElement>(
      '[name="nome_civil"]'
    )!;

    autofiliar(nome, "Maria Silva Souza");
    act(() => desfocar(nome));

    // o valor não está só no input — interpolou no texto do documento
    // (o termo renderiza o nome civil em caixa alta)
    expect(alvo.textContent).toContain("MARIA SILVA SOUZA");
  });

  it("campo controlado adota o autofill antes da próxima edição", () => {
    const onMudanca = vi.fn();
    const { alvo } = montar(
      <AssinaturaForm modo="termo" acao={acaoOk()} onMudanca={onMudanca} />
    );
    const logr = alvo.querySelector<HTMLInputElement>('[name="logradouro"]')!;
    const num = alvo.querySelector<HTMLInputElement>('[name="numero"]')!;

    autofiliar(logr, "Rua das Flores");
    // focar outro campo do bloco adota o DOM inteiro — sem isso o setEnd
    // da digitação reporia logradouro="" e apagava o autofill
    act(() => focar(num));
    act(() => digitar(num, "100"));

    expect(logr.value).toBe("Rua das Flores");
    const ultimo = onMudanca.mock.calls.at(-1)?.[0] as CivisDigitados;
    expect(ultimo.endereco.logradouro).toBe("Rua das Flores");
    expect(ultimo.endereco.numero).toBe("100");
  });
});


describe("endereço no exterior (spec 035/F2)", () => {
  it("submit leva sem_cep_br sem CEP/UF e o retrato acompanha o modo", async () => {
    const onMudanca = vi.fn();
    const acao = vi.fn<(fd: FormData) => Promise<{ ok: boolean }>>()
      .mockImplementation(async () => ({ ok: true }));
    const { alvo } = montar(
      <AssinaturaForm modo="termo" acao={acao} onMudanca={onMudanca} />
    );
    const linha = [...alvo.querySelectorAll("label")].find((l) =>
      l.textContent?.includes("Moro fora do Brasil")
    );
    expect(linha).toBeTruthy();

    act(() => clicar(linha!.querySelector('[role="checkbox"]')!));

    const aposToggle = onMudanca.mock.calls.at(-1)?.[0] as CivisDigitados;
    expect(aposToggle.endereco.sem_cep_br).toBe(true);

    expect(alvo.querySelector('[name="logradouro"]')).toBeNull();
    expect(alvo.querySelector('[name="complemento"]')).toBeNull();
    act(() => digitar(alvo.querySelector<HTMLInputElement>('[name="cidade"]')!, "Toronto, Canadá"));

    expect(alvo.querySelector('[name="cep"]')).toBeNull();
    expect(alvo.querySelector('[name="uf"]')).toBeNull();

    act(() => submeter(alvo.querySelector("form")!));
    await assentar();

    const fd = acao.mock.calls[0]?.[0] as FormData;
    expect(fd.get("sem_cep_br")).toBe("1");
    expect(fd.get("cep")).toBeNull();
    expect(fd.get("uf")).toBeNull();
    expect(fd.get("logradouro")).toBeNull();
    expect(fd.get("complemento")).toBeNull();
    expect(fd.get("cidade")).toBe("Toronto, Canadá");

    const ultimo = onMudanca.mock.calls.at(-1)?.[0] as CivisDigitados;
    expect(ultimo.endereco.sem_cep_br).toBe(true);
    expect(ultimo.endereco.cidade).toBe("Toronto, Canadá");
  });
});


describe("compatibilidade dos dialogs admin", () => {
  it("DadosCivisFields compacto mantém o contrato BR e oferece exterior", () => {
    const { alvo, desmontar } = montar(
      <form>
        <DadosCivisFields prefix="civis_" opcional compacto />
      </form>
    );

    expect(alvo.textContent).toContain("Moro fora do Brasil");
    expect(alvo.querySelector('[name="civis_cep"]')).not.toBeNull();
    expect(alvo.querySelector('[name="civis_cidade"]')).toBeNull();
    expect(alvo.querySelector('[name="civis_uf"]')).toBeNull();
    desmontar();
  });

  it("compacto com sem_cep_br true expõe cidade própria e omite CEP/UF", () => {
    const { alvo, desmontar } = montar(
      <form>
        <DadosCivisFields
          prefix="civis_"
          opcional
          compacto
          defaults={{
            nome_civil: null,
            rg: null,
            cpf: null,
            data_nascimento: null,
            endereco: {
              logradouro: "250 Bloor St W",
              numero: null,
              complemento: "Apt 402, M8X 0B2",
              bairro: null,
              cidade: "Toronto, Canadá",
              uf: null,
              cep: null,
              sem_cep_br: true,
            },
          }}
        />
      </form>
    );

    expect(alvo.querySelector('[name="civis_sem_cep_br"]')).not.toBeNull();
    expect(alvo.querySelector<HTMLInputElement>('[name="civis_cidade"]')?.value).toBe("Toronto, Canadá");
    expect(alvo.querySelector('[name="civis_cep"]')).toBeNull();
    expect(alvo.querySelector('[name="civis_uf"]')).toBeNull();
    desmontar();
  });
});
