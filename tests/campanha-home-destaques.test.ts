import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  documentosAbsorvidosCampanhaJovem,
  metaDestaquesCampanhaAdulto,
  metaDestaquesCampanhaJovem,
} from "@/lib/campanha/destaques";
import { montarDestaques } from "@/lib/destaques";
import {
  EXEMPLO_ADULTO_ENCERRADA,
  EXEMPLO_ADULTO_PENDENCIAS,
  EXEMPLO_JOVEM_70_PENDENTE,
} from "@/components/campanha/shared/fixtures";

describe("metadados do slot real da campanha nas homes", () => {
  it("adulto ativo absorve o termo somente quando ele é passo pendente do kit", () => {
    const meta = metaDestaquesCampanhaAdulto(EXEMPLO_ADULTO_PENDENCIAS);
    expect(meta).toMatchObject({
      ativa: true,
      absorveTermo: true,
      absorveDisponibilidade: false,
      absorveDocumentos: false,
      tituloAcessivel: "Campanha Deixa em dia",
    });

    const assinado = {
      ...EXEMPLO_ADULTO_PENDENCIAS,
      kitPadrao: {
        ...EXEMPLO_ADULTO_PENDENCIAS.kitPadrao,
        requisitos: EXEMPLO_ADULTO_PENDENCIAS.kitPadrao.requisitos.map((r) =>
          r.chave === "base:termo" ? { ...r, cumprido: true } : r
        ),
      },
    };
    expect(metaDestaquesCampanhaAdulto(assinado)?.absorveTermo).toBe(false);
  });

  it("campanha encerrada mantém slot de resultado, mas não absorve passos operacionais", () => {
    const meta = metaDestaquesCampanhaAdulto(EXEMPLO_ADULTO_ENCERRADA);
    expect(meta?.ativa).toBe(true);
    expect(meta?.absorveTermo).toBe(false);
    expect(meta?.absorveDisponibilidade).toBe(false);
  });

  it("fase desligada esconde o slot sem apagar a superfície dedicada", () => {
    expect(
      metaDestaquesCampanhaAdulto({
        ...EXEMPLO_ADULTO_PENDENCIAS,
        fase: "desligada",
      })
    ).toBeNull();
    expect(
      metaDestaquesCampanhaJovem({
        ...EXEMPLO_JOVEM_70_PENDENTE,
        fase: "desligada",
      })
    ).toBeNull();
  });

  it("jovem absorve disponibilidade e só os documentos representados pela campanha", () => {
    const resumo = {
      ...EXEMPLO_JOVEM_70_PENDENTE,
      kitPadrao: {
        ...EXEMPLO_JOVEM_70_PENDENTE.kitPadrao,
        requisitos: EXEMPLO_JOVEM_70_PENDENTE.kitPadrao.requisitos.map((r) =>
          r.chave === "jovem:disponibilidade" ? { ...r, cumprido: false } : r
        ),
      },
    };
    const documentos = [
      { id: "termo-1", slug: "termo-mentorando", titulo: "Termo", token: "t1", expirado: false },
      { id: "resp-1", slug: "autorizacao-responsavel", titulo: "Autorização", token: "r1", expirado: false },
      { id: "outro-1", slug: "outro-documento", titulo: "Outro", token: "o1", expirado: false },
      { id: "exp-1", slug: "termo-mentorando", titulo: "Termo expirado", token: null, expirado: true },
    ];

    expect(documentosAbsorvidosCampanhaJovem(resumo, documentos)).toEqual([
      "termo-1",
      "resp-1",
    ]);
    const meta = metaDestaquesCampanhaJovem(resumo, documentos);
    expect(meta).toMatchObject({
      ativa: true,
      absorveDisponibilidade: true,
      absorveDocumentos: false,
      documentosAbsorvidosIds: ["termo-1", "resp-1"],
    });
  });

  it("curadoria remove pendências absorvidas sem esconder documentos fora da campanha", () => {
    const documentos = [
      { id: "termo-1", slug: "termo-mentorando", titulo: "Termo", token: "t1", expirado: false },
      { id: "resp-1", slug: "autorizacao-responsavel", titulo: "Autorização", token: "r1", expirado: false },
      { id: "outro-1", slug: "outro-documento", titulo: "Outro", token: "o1", expirado: false },
    ];
    const meta = metaDestaquesCampanhaJovem(
      EXEMPLO_JOVEM_70_PENDENTE,
      documentos
    );
    const res = montarDestaques({
      superficie: "jovem",
      campanha: meta ?? undefined,
      documentosPendentes: documentos,
    });

    expect(res.itens.map((item) => item.kind)).toEqual([
      "campanha_slot",
      "documentos",
    ]);
    expect(res.omitirDocumentIds).toEqual(
      expect.arrayContaining(["termo-1", "resp-1", "outro-1"])
    );
    expect(res.omitirPendenciaIds).toEqual(
      expect.arrayContaining(["doc:termo-1", "doc:resp-1", "doc:outro-1"])
    );
  });

  it("homes não importam assets/engine 3D", () => {
    const adulto = readFileSync("src/app/(app)/(home)/page.tsx", "utf8");
    const jovem = readFileSync("src/app/(jovem)/jovem/page.tsx", "utf8");

    expect(adulto).not.toMatch(/three|GLB|viewer-3d/i);
    expect(jovem).not.toMatch(/three|GLB|viewer-3d/i);
  });

  it("inelegível ou ausência de participação não vira slot editorial na home", () => {
    const adultoInelegivel = metaDestaquesCampanhaAdulto({
      ...EXEMPLO_ADULTO_PENDENCIAS,
      fase: "inelegivel",
    });
    const jovemInelegivel = metaDestaquesCampanhaJovem({
      ...EXEMPLO_JOVEM_70_PENDENTE,
      fase: "inelegivel",
    });

    expect(adultoInelegivel).toBeNull();
    expect(jovemInelegivel).toBeNull();
    expect(metaDestaquesCampanhaAdulto(null)).toBeNull();
    expect(metaDestaquesCampanhaJovem(null)).toBeNull();

    const res = montarDestaques({
      superficie: "jovem",
      campanha: jovemInelegivel ?? undefined,
      documentosPendentes: [
        { id: "doc-1", slug: "outro-documento", titulo: "Outro", token: "d1" },
      ],
    });
    expect(res.temCampanha).toBe(false);
    expect(res.itens.some((item) => item.kind === "campanha_slot")).toBe(false);
    expect(res.itens.map((item) => item.kind)).toEqual(["documentos"]);
  });
});
