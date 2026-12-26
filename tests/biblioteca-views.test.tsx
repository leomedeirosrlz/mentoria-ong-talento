// @vitest-environment jsdom

// A biblioteca de Materiais: busca por número do encontro, partição sem
// sobra (todo material tem um lugar), volta de um documento com a busca e a
// posição, e os gestos de cada linha por papel.

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => "/materiais",
}));
vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock("@/lib/actions", () => ({
  marcarMaterialLido: vi.fn(async () => ({ ok: true })),
  anexarArquivoMaterial: vi.fn(async () => ({ ok: true })),
  removerArquivoMaterial: vi.fn(async () => ({ ok: true })),
  editarMaterial: vi.fn(async () => ({ ok: true })),
  deleteMaterial: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/actions-email", () => ({
  enviarMaterialEmail: vi.fn(async () => ({ ok: true })),
  reenviarComunicadoEmail: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

import { BibliotecaLista } from "@/components/biblioteca-lista";
import { numeroBuscado, separarAcervo } from "@/components/biblioteca-acervo";
import { BuscaMateriais } from "@/components/materiais-busca";
import { MateriaisLista } from "@/components/materiais-jovem-lista";
import type { Material } from "@/lib/types";
import { clicar, digitar, montar } from "./dom";

const mat = (over: Partial<Material>): Material => ({
  id: "m0",
  titulo: "Material",
  descricao: null,
  tipo: "conteudo",
  url: null,
  path: null,
  audiencia: "todos",
  encontro_num: null,
  ordem: 0,
  ...over,
});

const doEncontro = (n: number) =>
  mat({
    id: `r${n}`,
    titulo: `Roteiro Semana ${n}`,
    path: `doc:roteiro-encontro-${n}`,
    encontro_num: n,
  });
const PDM = mat({ id: "doc-instrumento-pdm", titulo: "PDM", path: "doc:instrumento-pdm" });
const GUIA = mat({ id: "g", titulo: "Guia do Mentor", tipo: "guia", path: "doc:guia-mentor-dpp" });
const MENSAGEM = mat({
  id: "msg",
  titulo: "Mensagem de preparação",
  tipo: "template",
  path: "doc:mensagem-preparacao",
  encontro_num: 1,
});
const MATERIAIS = [doEncontro(6), doEncontro(16), GUIA, MENSAGEM];
const POR_ENCONTRO = new Map([
  [1, [MENSAGEM]],
  [6, [doEncontro(6), PDM]],
  [16, [doEncontro(16)]],
]);

const campo = (alvo: ParentNode) =>
  alvo.querySelector("input[type='search']") as HTMLInputElement;
const botao = (alvo: ParentNode, nome: string | RegExp) =>
  [...alvo.querySelectorAll("button")].find((b) => {
    const rotulo = b.getAttribute("aria-label") ?? b.textContent ?? "";
    return typeof nome === "string" ? rotulo === nome : nome.test(rotulo);
  }) as HTMLButtonElement;
const quadro = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 300));
  });

beforeEach(() => {
  sessionStorage.clear();
  window.scrollTo = vi.fn();
});
afterEach(() => sessionStorage.clear());

describe("busca por número", () => {
  it("reconhece só o número do encontro", () => {
    expect(numeroBuscado("6")).toBe(6);
    expect(numeroBuscado("6º")).toBe(6);
    expect(numeroBuscado("encontro 6")).toBe(6);
    expect(numeroBuscado("360")).toBeNull();
    expect(numeroBuscado("roda 6")).toBeNull();
  });

  it("'6' traz o que se usa no 6º, inclusive o herdado do guia, e não o 16º", () => {
    const { alvo, desmontar } = montar(
      <BuscaMateriais materiais={MATERIAIS} porEncontro={POR_ENCONTRO}>
        <p>resto da tela</p>
      </BuscaMateriais>
    );
    act(() => digitar(campo(alvo), "6"));
    expect(alvo.textContent).toContain("Roteiro Semana 6");
    expect(alvo.textContent).toContain("PDM");
    expect(alvo.textContent).not.toContain("Roteiro Semana 16");
    expect(alvo.textContent).not.toContain("resto da tela");
    desmontar();
  });

  it("acha sem acento e oferece limpar quando não há nada", () => {
    const { alvo, desmontar } = montar(
      <BuscaMateriais materiais={MATERIAIS}>
        <p>resto da tela</p>
      </BuscaMateriais>
    );
    act(() => digitar(campo(alvo), "preparacao"));
    expect(alvo.textContent).toContain("Mensagem de preparação");
    act(() => digitar(campo(alvo), "zzz impossível"));
    expect(alvo.textContent).toContain("Nenhum material com");
    act(() => clicar(botao(alvo, "Limpar busca")));
    expect(alvo.textContent).toContain("resto da tela");
    desmontar();
  });
});

describe("voltar de um documento", () => {
  it("devolve a busca e a posição, uma vez só", async () => {
    const tela = () => (
      <BuscaMateriais materiais={MATERIAIS} porEncontro={POR_ENCONTRO}>
        <p>resto da tela</p>
      </BuscaMateriais>
    );
    const a = montar(tela());
    act(() => digitar(campo(a.alvo), "roteiro"));
    Object.defineProperty(window, "scrollY", { value: 420, configurable: true });
    const link = a.alvo.querySelector('a[href*="/materiais/documento/"]')!;
    link.addEventListener("click", (e) => e.preventDefault());
    act(() => clicar(link as HTMLElement));
    a.desmontar();

    const b = montar(tela());
    await quadro();
    expect(campo(b.alvo).value).toBe("roteiro");
    expect(window.scrollTo).toHaveBeenCalledWith(0, 420);
    b.desmontar();

    const c = montar(tela());
    await quadro();
    expect(campo(c.alvo).value).toBe("");
    c.desmontar();
  });
});

describe("acervo", () => {
  it("todo material cai na faixa ou num dos dois grupos", () => {
    const todos = [...MATERIAIS, mat({ id: "l", titulo: "Site", tipo: "link" })];
    const { mensagens, apoio } = separarAcervo(todos, true);
    const naFaixa = todos.filter((m) => m.encontro_num != null);
    const cobertos = new Set([...mensagens, ...apoio, ...naFaixa].map((m) => m.id));
    expect(cobertos.size).toBe(todos.length);
    // sem faixa (especialista), o que tem número também precisa de lugar
    const plano = separarAcervo(todos, false);
    expect(plano.mensagens.length + plano.apoio.length).toBe(todos.length);
  });

  it("tocar no número mostra os materiais daquele encontro", () => {
    const { alvo, desmontar } = montar(
      <BibliotecaLista materiais={MATERIAIS} porEncontro={POR_ENCONTRO} daVez={[6]} />
    );
    act(() => clicar(botao(alvo, "6º encontro, o da vez")));
    expect(alvo.textContent).toContain("Roteiro Semana 6");
    expect(alvo.textContent).not.toContain("Roteiro Semana 16");
    desmontar();
  });

  it("coordenação edita o que é do catálogo, nunca o doc herdado", () => {
    const { alvo, desmontar } = montar(
      <BibliotecaLista materiais={MATERIAIS} porEncontro={POR_ENCONTRO} ehCoord />
    );
    act(() => clicar(botao(alvo, "6º encontro")));
    expect(alvo.querySelector('[aria-label=\'Ações de "PDM"\']')).not.toBeNull();
    expect(alvo.querySelector('[aria-label=\'Ações de "Roteiro Semana 6"\']')).not.toBeNull();
    desmontar();
  });

  it("mensagem pronta tem Copiar", () => {
    const { alvo, desmontar } = montar(
      <BibliotecaLista
        materiais={MATERIAIS}
        porEncontro={POR_ENCONTRO}
        mensagens={{ "mensagem-preparacao": "Oi" }}
      />
    );
    expect(botao(alvo, "Copiar mensagem: Mensagem de preparação")).toBeTruthy();
    desmontar();
  });
});

describe("acervo do jovem", () => {
  it("o doc abre na casa dele e o que não liberou fica à parte", () => {
    const { alvo, desmontar } = montar(
      <MateriaisLista
        materiais={[GUIA, doEncontro(6)]}
        encCorrente={2}
      />
    );
    expect(
      alvo.querySelector("a[href='/jovem/materiais/documento/guia-mentor-dpp']")
    ).not.toBeNull();
    expect(alvo.querySelector("a[href*='roteiro-encontro-6']")).toBeNull();
    expect(alvo.textContent).toContain("Mais adiante na jornada");
    desmontar();
  });
});
