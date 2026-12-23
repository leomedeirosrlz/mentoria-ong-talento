// E1/T6: loader de anexos com cliente falso — autor, mime, tetos,
// prazos e distribuição começo/meio/fim. Nenhum Storage nem PDF real:
// download mockado, PDF sintético da demo (demoPdf).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoPdf } from "./demo/pdf";

const m = vi.hoisted(() => ({
  getMeComCliente: vi.fn(),
  getMinhasDuplas: vi.fn(),
}));
vi.mock("./queries", () => ({
  getMeComCliente: m.getMeComCliente,
  getMinhasDuplas: m.getMinhasDuplas,
}));

import { carregarAnexosDoMentor } from "./retrospectiva-anexos-ia-server";
import { anexosDoPrompt, ordemEspalhada } from "./retrospectiva-anexos-ia";

type Row = {
  registro_id: string;
  path: string;
  mime: string | null;
  tamanho: number | null;
  created_by: string | null;
};

const row = (numero: number, extra: Partial<Row> = {}): Row => ({
  registro_id: `r${numero}`,
  path: `r${numero}/doc.pdf`,
  mime: "application/pdf",
  tamanho: 1000,
  created_by: "mentor-1",
  ...extra,
});

function duplaCom(numeros: number[]) {
  return [
    {
      id: "d1",
      trilha: "dpp",
      mentor: { id: "mentor-1", nome: "Marta Mentor", nome_social: null },
      mentorado: { nome: "Ana Luiza Souza", nome_social: null },
      encontros: numeros.map((numero) => ({
        numero,
        status: "realizado",
        registro: { id: `r${numero}` },
      })),
    },
  ] as never;
}

/** Cliente falso: a query encadeada aplica de verdade os filtros in/eq
 *  capturados (é assim que "autor diferente" é provado no loader). */
function clienteFalso(
  rows: Row[],
  download: (path: string) => Promise<unknown>,
) {
  const filtros: { ids?: string[]; criadoPor?: string } = {};
  const chain: Record<string, unknown> = {
    select: () => chain,
    in: (_col: string, ids: string[]) => {
      filtros.ids = ids;
      return chain;
    },
    eq: (_col: string, valor: string) => {
      filtros.criadoPor = valor;
      return chain;
    },
    order: () => chain,
    then: (resolve: (v: unknown) => void) => {
      const filtradas = rows.filter(
        (r) =>
          (!filtros.ids || filtros.ids.includes(r.registro_id)) &&
          (!filtros.criadoPor || r.created_by === filtros.criadoPor),
      );
      resolve({ data: filtradas, error: null });
    },
  };
  return {
    from: vi.fn(() => chain),
    storage: { from: vi.fn(() => ({ download })) },
  } as never;
}

const pdfBom = async () => ({
  data: new Blob([
    new Uint8Array(demoPdf("Plano de estudos", "Documento construído em conjunto ao longo do ano.")),
  ]),
  error: null,
});

beforeEach(() => {
  vi.resetAllMocks();
  m.getMeComCliente.mockResolvedValue({ id: "mentor-1" });
});

describe("carregarAnexosDoMentor com cliente falso", () => {
  it("autor diferente e sem created_by ficam fora (filtro eq do loader)", async () => {
    m.getMinhasDuplas.mockResolvedValue(duplaCom([1]));
    const download = vi.fn(pdfBom);
    const cliente = clienteFalso(
      [row(1, { created_by: "outra-pessoa" }), row(1, { created_by: null, path: "r1/sem-autor.pdf" })],
      download,
    );
    const saida = await carregarAnexosDoMentor(cliente);
    expect(saida[0].anexos).toEqual([]);
    expect(download).not.toHaveBeenCalled();
  });

  it("imagem nunca é baixada", async () => {
    m.getMinhasDuplas.mockResolvedValue(duplaCom([1]));
    const download = vi.fn(pdfBom);
    const cliente = clienteFalso([row(1, { mime: "image/png", path: "r1/foto.png" })], download);
    const saida = await carregarAnexosDoMentor(cliente);
    expect(download).not.toHaveBeenCalled();
    expect(saida[0].anexos).toEqual([
      expect.objectContaining({ mime: "image/png", texto: null }),
    ]);
    expect(anexosDoPrompt(saida[0]).contadores.imagensPuladas).toBe(1);
  });

  it("PDF acima de 8 MB não é baixado e conta ilegível", async () => {
    m.getMinhasDuplas.mockResolvedValue(duplaCom([1]));
    const download = vi.fn(pdfBom);
    const cliente = clienteFalso([row(1, { tamanho: 9_000_000 })], download);
    const saida = await carregarAnexosDoMentor(cliente);
    expect(download).not.toHaveBeenCalled();
    expect(saida[0].anexos[0]).toMatchObject({ texto: null, ilegivel: true });
  });

  it("teto de downloads: baixa até o teto, resto excedido por teto (não ilegível)", async () => {
    m.getMinhasDuplas.mockResolvedValue(duplaCom([1]));
    const download = vi.fn(pdfBom);
    const rows = Array.from({ length: 5 }, (_, i) =>
      row(1, { path: `r1/doc${i}.pdf` }),
    );
    const cliente = clienteFalso(rows, download);
    const saida = await carregarAnexosDoMentor(cliente, { maxDownloads: 2 });
    expect(download).toHaveBeenCalledTimes(2);
    const contadores = anexosDoPrompt(saida[0]).contadores;
    expect(contadores.excedidosPorTeto).toBe(3);
    expect(contadores.pdfsIlegiveis).toBe(0);
    expect(contadores.usados).toBe(1);
  });

  it("distribuição: com teto pequeno, começo, meio e fim baixam", async () => {
    m.getMinhasDuplas.mockResolvedValue(duplaCom([1, 2, 3, 4, 5, 6]));
    const baixados: string[] = [];
    const download = vi.fn(async (path: string) => {
      baixados.push(path);
      return pdfBom();
    });
    const rows = [1, 2, 3, 4, 5, 6].flatMap((n) =>
      [0, 1].map((i) => row(n, { path: `r${n}/doc${i}.pdf` })),
    );
    const cliente = clienteFalso(rows, download);
    await carregarAnexosDoMentor(cliente, { maxDownloads: 3 });
    const numerosBaixados = baixados.map((p) => p.split("/")[0]);
    // ordem espalhada de [1..6] começa 1, 4(?), 6 — fim do ano presente já no teto 3
    expect(baixados).toHaveLength(3);
    expect(numerosBaixados).toContain("r6");
    expect(new Set(numerosBaixados).size).toBe(3);
  });

  it("erro de download e PDF vazio viram ilegível, sem derrubar", async () => {
    m.getMinhasDuplas.mockResolvedValue(duplaCom([1, 2]));
    const download = vi.fn(async (path: string) =>
      path.startsWith("r1")
        ? { data: null, error: { message: "boom" } }
        : { data: new Blob([]), error: null },
    );
    const cliente = clienteFalso([row(1), row(2)], download);
    const saida = await carregarAnexosDoMentor(cliente);
    expect(saida[0].anexos).toHaveLength(2);
    expect(saida[0].anexos.every((a) => a.ilegivel === true)).toBe(true);
  });

  it("download travado estoura o prazo por download e vira skip", async () => {
    m.getMinhasDuplas.mockResolvedValue(duplaCom([1]));
    const download = vi.fn(() => new Promise<never>(() => {}));
    const cliente = clienteFalso([row(1)], download);
    const saida = await carregarAnexosDoMentor(cliente, { prazoDownloadMs: 30 });
    expect(saida[0].anexos[0]).toMatchObject({ texto: null, ilegivel: true });
  });

  it("orçamento de prazo da carga: depois dele, resto excedido sem baixar", async () => {
    m.getMinhasDuplas.mockResolvedValue(duplaCom([1]));
    const download = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 40));
      return pdfBom();
    });
    const rows = Array.from({ length: 4 }, (_, i) => row(1, { path: `r1/doc${i}.pdf` }));
    const cliente = clienteFalso(rows, download);
    const saida = await carregarAnexosDoMentor(cliente, {
      prazoMs: 50,
      prazoDownloadMs: 1000,
    });
    const contadores = anexosDoPrompt(saida[0]).contadores;
    expect(contadores.excedidosPorTeto).toBeGreaterThan(0);
    expect(download.mock.calls.length).toBeLessThan(4);
  });

  it("não mentor: nenhuma dupla sua, nenhuma query de anexos", async () => {
    m.getMeComCliente.mockResolvedValue({ id: "mentor-9" });
    m.getMinhasDuplas.mockResolvedValue(duplaCom([1]));
    const download = vi.fn(pdfBom);
    const cliente = clienteFalso([row(1)], download);
    expect(await carregarAnexosDoMentor(cliente)).toEqual([]);
    expect(download).not.toHaveBeenCalled();
  });

  it("PDF bom: texto extraído local entra para o prompt", async () => {
    m.getMinhasDuplas.mockResolvedValue(duplaCom([1]));
    const cliente = clienteFalso([row(1)], vi.fn(pdfBom));
    const saida = await carregarAnexosDoMentor(cliente);
    expect(saida[0].anexos[0].texto).toContain("Plano de estudos");
  });
});

describe("ordemEspalhada (E1/T5)", () => {
  it("começo, meio e fim aparecem cedo", () => {
    const ordem = ordemEspalhada([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(ordem.slice(0, 3)).toEqual(
      expect.arrayContaining([1, 5, 9]),
    );
    expect([...ordem].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});
