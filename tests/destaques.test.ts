// @vitest-environment jsdom

import { act, createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BannerCarousel, CartaoDestaque } from "@/components/destaques";
import {
  calcularResumoCadastroAdulto,
  calcularResumoCadastroJovem,
  type LacunaCadastroId,
  type LacunaCadastroItem,
  type ResumoCadastroDinamico,
} from "@/lib/cadastro-lacunas";
import {
  formatarResumoCampanha,
  ITENS_ESTRUTURAIS_FORA_DESTAQUES,
  LIMITE_CARDS_DESTAQUE,
  montarDestaques,
  type AvisoDestaqueInput,
  type DestaqueCardItem,
} from "@/lib/destaques";
import {
  derivarPendencias,
  filtrarPendenciasPromovidasHome,
} from "@/lib/pendencias-jovem";
import type { Profile } from "@/lib/types";
import { clicar, montar } from "./dom";
import { temStoriesDaJovem } from "@/lib/jornada";

describe("convite para a retrospectiva na home", () => {
  const fechada = {
    id: "antiga",
    trilha: "dpp",
    status: "encerrada",
    iniciada_em: "2026-01-06",
    encerrada_em: "2026-03-01",
  };
  const ativa = {
    id: "atual",
    trilha: "dpp",
    status: "ativa",
    iniciada_em: "2026-03-10",
    encerrada_em: null,
  };
  const realizado = (duplaId: string, numero = 1) => ({
    dupla_id: duplaId,
    status: "realizado",
    numero,
  });

  it("gate por pessoa: jornada anterior desbloqueada libera mesmo com a corrente em andamento", () => {
    // rematch: a dupla antiga fechou com encontros — a edição abre pela
    // pessoa, sem depender da dupla única da RPC jovem_jornada
    expect(
      temStoriesDaJovem(
        [fechada, ativa],
        [realizado("antiga"), realizado("antiga", 2)],
      ),
    ).toBe(true);
  });

  it("libera jornada ativa com qualquer realizado, inclusive no 13º; fechada vazia fica fora", () => {
    expect(
      temStoriesDaJovem([ativa], [realizado("atual"), realizado("atual", 2)]),
    ).toBe(true);
    expect(
      temStoriesDaJovem(
        [ativa],
        Array.from({ length: 13 }, (_, i) => realizado("atual", i + 1)),
      ),
    ).toBe(true);
    expect(temStoriesDaJovem([ativa], [])).toBe(false);
    expect(temStoriesDaJovem([fechada], [])).toBe(false);
    expect(temStoriesDaJovem([], [realizado("antiga")])).toBe(false);
  });

  it("16º realizado na própria jornada viva também libera", () => {
    expect(temStoriesDaJovem([ativa], [realizado("atual", 16)])).toBe(true);
  });

  it("encontro de dupla que não é dela não conta", () => {
    expect(temStoriesDaJovem([ativa], [realizado("alheia")])).toBe(false);
  });

  it("prioriza urgentes, preserva a campanha e mantém o convite restrito à home jovem", () => {
    const input = {
      avisos: [aviso("agora", "urgente", "Aviso")],
      campanha: { ativa: true },
      retrospectivaLiberada: true,
    };
    const jovem = montarDestaques({ ...input, superficie: "jovem" });
    expect(jovem.itens.map((i) => i.kind)).toEqual([
      "aviso_urgente",
      "retrospectiva",
      "campanha_slot",
    ]);
    expect(jovem.omitirAvisoIds).toEqual(["agora"]);
    for (const superficie of ["equipe", "coordenacao"] as const) {
      expect(
        montarDestaques({ ...input, superficie }).itens.some(
          (i) => i.kind === "retrospectiva",
        ),
      ).toBe(false);
    }
    expect(montarDestaques({ superficie: "jovem" }).itens).toHaveLength(0);
  });

  it("mentor (equipe) com publicada entra com href próprio, na mesma posição do convite da jovem", () => {
    const comPublicada = montarDestaques({
      superficie: "equipe",
      retrospectivaPublicada: true,
      avisos: [aviso("agora", "urgente", "Aviso")],
      campanha: { ativa: true },
    });
    expect(comPublicada.itens.map((i) => i.kind)).toEqual([
      "aviso_urgente",
      "retrospectiva",
      "campanha_slot",
    ]);
    const banner = comPublicada.itens.find((i) => i.kind === "retrospectiva");
    if (banner?.kind !== "retrospectiva") throw new Error("banner ausente");
    expect(banner.acaoPrincipal.href).toBe("/minha-retrospectiva");
    expect(banner.titulo).toBe("Tenho uma coisa pra você");
  });

  it("mentor sem publicada não entra; coordenação com publicada também não", () => {
    for (const retrospectivaPublicada of [undefined, false]) {
      expect(
        montarDestaques({ superficie: "equipe", retrospectivaPublicada }).itens.some(
          (i) => i.kind === "retrospectiva",
        ),
      ).toBe(false);
    }
    expect(
      montarDestaques({ superficie: "coordenacao", retrospectivaPublicada: true }).itens.some(
        (i) => i.kind === "retrospectiva",
      ),
    ).toBe(false);
    // a flag do mentor não destrava a jovem: lá o gate segue a liberada
    expect(
      montarDestaques({ superficie: "jovem", retrospectivaPublicada: true }).itens.some(
        (i) => i.kind === "retrospectiva",
      ),
    ).toBe(false);
  });

  it("demo intacta: banner de demo tem precedência e coordenação segue fora", () => {
    const demoEquipe = montarDestaques({
      superficie: "equipe",
      retrospectivaDemo: true,
      retrospectivaPublicada: true,
    });
    const banner = demoEquipe.itens.find((i) => i.kind === "retrospectiva");
    if (banner?.kind !== "retrospectiva") throw new Error("banner demo ausente");
    expect(banner.acaoPrincipal.href).toBe("/demo/minha-retrospectiva");

    expect(
      montarDestaques({
        superficie: "coordenacao",
        retrospectivaDemo: true,
        retrospectivaPublicada: true,
      }).itens.some((i) => i.kind === "retrospectiva"),
    ).toBe(false);
  });
});

function aviso(
  id: string,
  prioridade: AvisoDestaqueInput["prioridade"],
  titulo = `Aviso ${id}`
): AvisoDestaqueInput {
  return {
    id,
    prioridade,
    titulo,
    corpo: `Corpo do ${titulo}.`,
    created_at: "2026-12-03T12:00:00Z",
  };
}

describe("montarDestaques — curadoria e deduplicação (T016 / T018)", () => {
  it("0 cards quando não há pendências nem campanha nem avisos destacados", () => {
    const res = montarDestaques({
      superficie: "equipe",
      termoPendente: false,
      disponibilidadePendente: false,
      avisos: [aviso("n1", "normal", "Gravação disponível")],
    });
    expect(res.itens).toEqual([]);
    expect(res.temCampanha).toBe(false);
    expect(res.omitirAvisoIds).toEqual([]);
  });

  it("1 card operacional mantém nome acessível e destino originais", () => {
    const termoUnico = montarDestaques({
      superficie: "equipe",
      termoPendente: true,
    });
    expect(termoUnico.itens).toHaveLength(1);
    expect(termoUnico.itens[0]).toMatchObject({
      kind: "termo",
      titulo: "Assine o termo de adesão",
      permiteFaixaUnica: true,
      acaoPrincipal: { rotulo: "Assinar termo", href: "/assinar" },
    });

    const dispUnica = montarDestaques({
      superficie: "equipe",
      disponibilidadePendente: true,
    });
    expect(dispUnica.itens).toHaveLength(1);
    expect(dispUnica.itens[0]).toMatchObject({
      kind: "disponibilidade",
      titulo: "Marque seus horários livres",
      corpo: "Ajuda a combinar os encontros mais fácil.",
      permiteFaixaUnica: true,
      acaoPrincipal: { rotulo: "Marcar horários", href: "/perfil" },
    });
  });

  it("limita em 5 cards totais e 2 avisos no máximo, com urgente sempre primeiro", () => {
    const res = montarDestaques({
      superficie: "equipe",
      termoPendente: true,
      disponibilidadePendente: true,
      perfilIncompleto: true,
      campanha: { ativa: true },
      documentosPendentes: [
        {
          id: "d1",
          slug: "termo-mentorando",
          titulo: "Termo",
          token: "tok1",
        },
      ],
      avisos: [
        aviso("imp1", "importante", "Importante 1"),
        aviso("urg1", "urgente", "Urgente 1"),
        aviso("imp2", "importante", "Importante 2"),
        aviso("n1", "normal", "Normal ignorado"),
      ],
    });

    expect(res.itens).toHaveLength(LIMITE_CARDS_DESTAQUE);
    expect(res.itens[0].kind).toBe("aviso_urgente");
    expect(res.itens[1].kind).toBe("campanha_slot");
    expect(res.itens[2].kind).toBe("termo");
    expect(res.itens[3].kind).toBe("documentos");
    expect(res.itens[4].kind).toBe("disponibilidade");
    expect(
      res.itens.filter(
        (i) => i.kind === "aviso_urgente" || i.kind === "aviso_importante"
      ).length
    ).toBeLessThanOrEqual(2);
    expect(res.omitirAvisoIds).toEqual(["urg1"]);
  });

  it("absorve termo e disponibilidade quando a campanha os assume", () => {
    const res = montarDestaques({
      superficie: "equipe",
      termoPendente: true,
      disponibilidadePendente: true,
      campanha: {
        ativa: true,
        absorveTermo: true,
        absorveDisponibilidade: true,
      },
      avisos: [aviso("imp1", "importante", "Plantão de apoio")],
    });

    expect(res.termoAbsorvido).toBe(true);
    expect(res.disponibilidadeAbsorvida).toBe(true);
    expect(res.itens.map((i) => i.kind)).toEqual([
      "campanha_slot",
      "aviso_importante",
    ]);
  });

  it("consolida múltiplos documentos em um único card e diferencia termo vs responsável vs expirado", () => {
    const comTermo = montarDestaques({
      superficie: "jovem",
      documentosPendentes: [
        {
          id: "resp-1",
          slug: "autorizacao-responsavel",
          titulo: "Autorização",
          token: "tok-resp",
        },
        {
          id: "termo-1",
          slug: "termo-mentorando",
          titulo: "Termo de participação",
          token: "tok-termo",
        },
      ],
    });
    expect(comTermo.itens).toHaveLength(1);
    expect(comTermo.itens[0]).toMatchObject({
      kind: "documentos",
      tom: "warn",
      metaDireita: "+1 pendente",
      corpo: "Leva poucos minutos e deixa tudo certo.",
      acaoPrincipal: { rotulo: "Assinar termo", href: "/assinar/tok-termo" },
      acaoSecundaria: { rotulo: "Ver todos", href: "/jovem#docs-titulo" },
    });
    expect(comTermo.omitirDocumentIds).toEqual(["resp-1", "termo-1"]);
    expect(comTermo.omitirPendenciaIds).toEqual(["doc:resp-1", "doc:termo-1"]);

    const soResp = montarDestaques({
      superficie: "jovem",
      documentosPendentes: [
        {
          id: "resp-1",
          slug: "autorizacao-responsavel",
          titulo: "Autorização",
          token: "tok-resp",
        },
      ],
    });
    expect(soResp.itens[0]).toMatchObject({
      kind: "documentos",
      tom: "info",
      eyebrow: "Para seu responsável",
      acaoPrincipal: { rotulo: "Encaminhar link", href: "/assinar/tok-resp" },
    });

    const expirado = montarDestaques({
      superficie: "jovem",
      documentosPendentes: [
        {
          id: "exp-1",
          slug: "termo-mentorando",
          titulo: "Termo",
          token: null,
          expirado: true,
        },
      ],
    });
    expect(expirado.itens[0]).toMatchObject({
      kind: "documentos",
      tom: "neutro",
      icone: "hourglass",
      titulo: "Esse link venceu",
      corpo: "Peça um novo pra coordenação.",
    });
    if (expirado.itens[0].kind !== "campanha_slot") {
      expect(expirado.itens[0].acaoPrincipal).toBeUndefined();
    }
  });

  it("coordenação pura nunca inclui campanha pessoal e ignora plantão como tipo dedicado", () => {
    const res = montarDestaques({
      superficie: "coordenacao",
      termoPendente: true,
      campanha: { ativa: true, absorveTermo: true },
      avisos: [
        aviso("imp1", "importante", "Plantão de apoio sexta às 18h"),
        aviso("imp2", "importante", "Supervisão geral"),
      ],
    });

    expect(res.temCampanha).toBe(false);
    expect(res.termoAbsorvido).toBe(false);
    expect(res.itens.map((i) => i.kind)).toEqual([
      "termo",
      "aviso_importante",
      "aviso_importante",
    ]);
    for (const item of res.itens) {
      expect(item.kind).not.toBe("plantao");
      expect(ITENS_ESTRUTURAIS_FORA_DESTAQUES as readonly string[]).not.toContain(
        item.kind
      );
    }
  });

  it("separa requisitos binários do kit dos pontos da trilha sem hardcodar denominador", () => {
    const resumo = formatarResumoCampanha({
      requisitosConcluidos: 2,
      requisitosTotal: 3,
      pontosAtuais: 95,
      metaPontos: 170,
    });
    expect(resumo.requisitosLabel).toBe("Passos do kit: 2 de 3");
    expect(resumo.pontosLabel).toBe("Jornada: 95 de 170 pts");
  });

  it("filtra apenas doc:* e aviso:* promovidos na Home sem afetar outros tipos nem derivarPendencias da agenda", () => {
    const brutas = derivarPendencias({
      hoje: "2026-12-03",
      encontros: [],
      avaliacoes: [
        {
          id: "enc-1",
          rotulo: "1º encontro",
          realizadoEm: "2026-12-02T14:00:00Z",
        },
      ],
      documentos: [
        {
          id: "doc-1",
          slug: "termo-mentorando",
          titulo: "Termo",
          status: "pendente",
          token: "tok-1",
        },
      ],
      combinados: [],
      sugestoes: [],
      avisos: [
        {
          id: "av-1",
          titulo: "Aviso importante",
          prioridade: "importante",
          criadoEm: "2026-12-03T10:00:00Z",
        },
      ],
      retro: [],
    });

    // Motor puro segue intacto para /jovem/agenda
    expect(brutas.map((p) => p.id)).toEqual([
      "doc:doc-1",
      "avaliacoes",
      "aviso:av-1",
    ]);
    expect(brutas[0].destaque).toBe(true);

    const destaques = montarDestaques({
      superficie: "jovem",
      documentosPendentes: [
        {
          id: "doc-1",
          slug: "termo-mentorando",
          titulo: "Termo",
          token: "tok-1",
        },
      ],
      avisos: [aviso("av-1", "importante", "Aviso importante")],
    });

    // Passar IDs não-promovíveis (ex.: "avaliacoes") também é ignorado
    const filtradas = filtrarPendenciasPromovidasHome(brutas, [
      ...destaques.omitirPendenciaIds,
      "avaliacoes",
    ]);

    expect(filtradas.totalAntes).toBe(3);
    expect(filtradas.omitidos).toBe(2);
    expect(filtradas.pendencias.map((p) => p.id)).toEqual(["avaliacoes"]);
    // Novo primeiro item herda destaque preenchido
    expect(filtradas.pendencias[0].destaque).toBe(true);
  });
});

const ROTULO_LACUNA: Record<LacunaCadastroId, string> = {
  endereco: "Endereço",
  whatsapp: "WhatsApp",
  disponibilidade: "Disponibilidade",
  foto: "Foto",
  bio: "Sobre você",
  dados_pessoais: "Dados pessoais",
};

function lacuna(
  id: LacunaCadastroId,
  rotulo = ROTULO_LACUNA[id]
): LacunaCadastroItem {
  return {
    id,
    rotulo,
    prioritaria:
      id === "endereco" || id === "whatsapp" || id === "disponibilidade",
  };
}

function resumoCadastro(
  patch: Partial<ResumoCadastroDinamico> = {}
): ResumoCadastroDinamico {
  return {
    modo: "adulto",
    lacunas: [],
    precisaConfirmar: false,
    gruposParaConferir: [],
    ...patch,
  };
}

function criarPointerEvent(
  tipo: string,
  {
    pointerId = 1,
    clientX = 0,
    pointerType = "mouse",
    button = 0,
  }: {
    pointerId?: number;
    clientX?: number;
    pointerType?: string;
    button?: number;
  } = {}
): Event {
  const ev = new Event(tipo, { bubbles: true, cancelable: true });
  Object.defineProperties(ev, {
    pointerId: { value: pointerId },
    clientX: { value: clientX },
    pointerType: { value: pointerType },
    button: { value: button },
  });
  return ev;
}

describe("montarDestaques — card dinâmico de cadastro (Spec 035 F4)", () => {
  it("não emite card de cadastro quando não há lacunas nem conferência pendente", () => {
    const res = montarDestaques({
      superficie: "jovem",
      perfilIncompleto: true,
      cadastroDinamico: resumoCadastro({
        modo: "jovem",
        lacunas: [],
        precisaConfirmar: false,
        gruposParaConferir: ["endereco", "whatsapp", "disponibilidade"],
      }),
    });

    expect(res.itens).toEqual([]);
  });

  it("gera card focado quando falta apenas 1 lacuna (endereço) com fallback #endereco para jovem e adulto", () => {
    const jovem = montarDestaques({
      superficie: "jovem",
      cadastroDinamico: resumoCadastro({
        modo: "jovem",
        lacunas: [lacuna("endereco")],
      }),
    });

    expect(jovem.itens).toHaveLength(1);
    expect(jovem.itens[0]).toMatchObject({
      id: "cadastro-dinamico",
      kind: "pendencia_cadastro",
      tom: "warn",
      titulo: "Complete seu endereço",
      corpo: "Informe seu endereço para receber os materiais da campanha.",
      acaoPrincipal: {
        rotulo: "Preencher agora",
        href: "/jovem/perfil#endereco",
        acaoId: "abrir_modal_cadastro",
      },
      permiteFaixaUnica: true,
    });

    const adulto = montarDestaques({
      superficie: "equipe",
      cadastroDinamico: resumoCadastro({
        modo: "adulto",
        lacunas: [lacuna("endereco")],
      }),
    });
    expect(adulto.itens[0]).toMatchObject({
      acaoPrincipal: {
        rotulo: "Preencher agora",
        href: "/perfil#endereco",
        acaoId: "abrir_modal_cadastro",
      },
    });
  });

  it("adapta copy para lacuna única de ficha do jovem vs dados pessoais do adulto", () => {
    const jovem = montarDestaques({
      superficie: "jovem",
      cadastroDinamico: resumoCadastro({
        modo: "jovem",
        lacunas: [lacuna("dados_pessoais", "Ficha do programa")],
      }),
    });
    expect(jovem.itens[0]).toMatchObject({
      kind: "pendencia_cadastro",
      tom: "neutro",
      titulo: "Complete sua ficha",
      acaoPrincipal: {
        rotulo: "Preencher agora",
        href: "/jovem/perfil",
        acaoId: "abrir_modal_cadastro",
      },
    });

    const adulto = montarDestaques({
      superficie: "equipe",
      cadastroDinamico: resumoCadastro({
        modo: "adulto",
        lacunas: [lacuna("dados_pessoais")],
      }),
    });
    expect(adulto.itens[0]).toMatchObject({
      kind: "pendencia_cadastro",
      tom: "neutro",
      titulo: "Complete seus dados",
      acaoPrincipal: {
        href: "/perfil",
        acaoId: "abrir_modal_cadastro",
      },
    });
  });

  it("lista até 3 rótulos com prioritárias na frente e resume excedentes com 'e mais N'", () => {
    const tres = montarDestaques({
      superficie: "jovem",
      cadastroDinamico: resumoCadastro({
        modo: "jovem",
        lacunas: [lacuna("foto"), lacuna("endereco"), lacuna("whatsapp")],
      }),
    });
    expect(tres.itens[0]).toMatchObject({
      kind: "pendencia_cadastro",
      tom: "warn",
      metaDireita: "3 pendentes",
      titulo: "Complete seu cadastro",
      corpo: "Faltam: Endereço, WhatsApp e Foto.",
      acaoPrincipal: {
        rotulo: "Completar agora",
        href: "/jovem/perfil#endereco",
        acaoId: "abrir_modal_cadastro",
      },
    });

    const cinco = montarDestaques({
      superficie: "equipe",
      cadastroDinamico: resumoCadastro({
        modo: "adulto",
        lacunas: [
          lacuna("bio"),
          lacuna("foto"),
          lacuna("endereco"),
          lacuna("whatsapp"),
          lacuna("disponibilidade"),
        ],
      }),
    });
    expect(cinco.itens[0]).toMatchObject({
      kind: "pendencia_cadastro",
      metaDireita: "5 pendentes",
      corpo: "Faltam: Endereço, WhatsApp, Disponibilidade e mais 2.",
    });
  });

  it("gera card de conferência quando não há lacunas mas dados pré-preenchidos precisam confirmação", () => {
    const res = montarDestaques({
      superficie: "jovem",
      cadastroDinamico: resumoCadastro({
        modo: "jovem",
        lacunas: [],
        precisaConfirmar: true,
        gruposParaConferir: ["endereco", "whatsapp", "foto"],
      }),
    });

    expect(res.itens).toHaveLength(1);
    expect(res.itens[0]).toMatchObject({
      id: "cadastro-dinamico",
      kind: "pendencia_cadastro",
      tom: "info",
      eyebrow: "Seu cadastro",
      metaDireita: "Conferir",
      titulo: "Confirme seus dados",
      corpo: "Dê uma olhada rápida pra ver se está tudo certo.",
      acaoPrincipal: {
        rotulo: "Conferir dados",
        href: "/jovem/perfil#endereco",
        acaoId: "abrir_modal_cadastro",
      },
    });
  });

  it("deduplica disponibilidade-horarios quando cadastroDinamico cobre múltiplas lacunas", () => {
    const res = montarDestaques({
      superficie: "equipe",
      disponibilidadePendente: true,
      cadastroDinamico: resumoCadastro({
        modo: "adulto",
        lacunas: [lacuna("endereco"), lacuna("disponibilidade")],
      }),
    });

    expect(res.disponibilidadeAbsorvida).toBe(true);
    expect(res.itens).toHaveLength(1);
    expect(res.itens[0]).toMatchObject({
      kind: "pendencia_cadastro",
      titulo: "Complete seu cadastro",
      corpo: "Faltam: Endereço e Disponibilidade.",
      acaoPrincipal: { acaoId: "abrir_modal_cadastro" },
    });
  });

  it("deduplica disponibilidade-horarios quando cadastroDinamico tem apenas disponibilidade e abre modal", () => {
    const res = montarDestaques({
      superficie: "jovem",
      disponibilidadePendente: true,
      cadastroDinamico: resumoCadastro({
        modo: "jovem",
        lacunas: [lacuna("disponibilidade")],
        precisaConfirmar: false,
      }),
    });

    expect(res.disponibilidadeAbsorvida).toBe(true);
    expect(res.itens).toHaveLength(1);
    expect(res.itens[0]).toMatchObject({
      id: "cadastro-dinamico",
      kind: "pendencia_cadastro",
      eyebrow: "Agenda",
      icone: "calendar",
      titulo: "Marque seus horários livres",
      corpo: "Ajuda a combinar os encontros mais fácil.",
      acaoPrincipal: {
        rotulo: "Marcar horários",
        href: "/jovem/perfil",
        acaoId: "abrir_modal_cadastro",
      },
    });
  });

  it("usa CTAs específicos para lacuna única de foto, bio, WhatsApp e disponibilidade com conferência", () => {
    const foto = montarDestaques({
      superficie: "jovem",
      cadastroDinamico: resumoCadastro({
        modo: "jovem",
        lacunas: [lacuna("foto")],
      }),
    });
    expect(foto.itens[0]).toMatchObject({
      acaoPrincipal: { rotulo: "Adicionar foto" },
    });

    const bio = montarDestaques({
      superficie: "jovem",
      cadastroDinamico: resumoCadastro({
        modo: "jovem",
        lacunas: [lacuna("bio")],
      }),
    });
    expect(bio.itens[0]).toMatchObject({
      acaoPrincipal: { rotulo: "Escrever agora" },
    });

    const whatsapp = montarDestaques({
      superficie: "equipe",
      cadastroDinamico: resumoCadastro({
        modo: "adulto",
        lacunas: [lacuna("whatsapp")],
      }),
    });
    expect(whatsapp.itens[0]).toMatchObject({
      acaoPrincipal: { rotulo: "Adicionar WhatsApp" },
    });

    const dispComConferencia = montarDestaques({
      superficie: "jovem",
      cadastroDinamico: resumoCadastro({
        modo: "jovem",
        lacunas: [lacuna("disponibilidade")],
        precisaConfirmar: true,
      }),
    });
    expect(dispComConferencia.itens[0]).toMatchObject({
      titulo: "Marque seus horários livres",
      corpo: "Ajuda a combinar os encontros mais fácil.",
      acaoPrincipal: { rotulo: "Marcar horários" },
    });
  });

  it("filtra disponibilidade do card dinâmico quando campanha.absorveDisponibilidade está ativo", () => {
    const comOutraLacuna = montarDestaques({
      superficie: "jovem",
      disponibilidadePendente: true,
      campanha: { ativa: true, absorveDisponibilidade: true },
      cadastroDinamico: resumoCadastro({
        modo: "jovem",
        lacunas: [lacuna("endereco"), lacuna("disponibilidade")],
      }),
    });

    expect(comOutraLacuna.disponibilidadeAbsorvida).toBe(true);
    expect(comOutraLacuna.itens.map((i) => i.kind)).toEqual([
      "campanha_slot",
      "pendencia_cadastro",
    ]);
    expect(comOutraLacuna.itens[1]).toMatchObject({
      titulo: "Complete seu endereço",
      corpo: "Informe seu endereço para receber os materiais da campanha.",
    });

    const soDisponibilidade = montarDestaques({
      superficie: "equipe",
      disponibilidadePendente: true,
      campanha: { ativa: true, absorveDisponibilidade: true },
      cadastroDinamico: resumoCadastro({
        modo: "adulto",
        lacunas: [lacuna("disponibilidade")],
        precisaConfirmar: false,
      }),
    });

    expect(soDisponibilidade.disponibilidadeAbsorvida).toBe(true);
    expect(soDisponibilidade.itens.map((i) => i.kind)).toEqual([
      "campanha_slot",
    ]);

    // Coordenação pura não recebe campanha pessoal, logo disponibilidade não é filtrada
    const coord = montarDestaques({
      superficie: "coordenacao",
      campanha: { ativa: true, absorveDisponibilidade: true },
      cadastroDinamico: resumoCadastro({
        modo: "adulto",
        lacunas: [lacuna("endereco"), lacuna("disponibilidade")],
      }),
    });
    expect(coord.temCampanha).toBe(false);
    expect(coord.itens).toHaveLength(1);
    expect(coord.itens[0]).toMatchObject({
      titulo: "Complete seu cadastro",
      corpo: "Faltam: Endereço e Disponibilidade.",
    });
  });

  it("mantém prioridade de avisos urgentes/campanha, limites e zero PII com resumo real", () => {
    const meJovem: Profile = {
      id: "p-jovem",
      user_id: "u-jovem",
      nome: "Jovem Teste",
      email: "sigiloso@teste.local",
      whatsapp: "11988887777",
      role: "mentorado",
      ativo: true,
      bio: "Texto muito sensível da bio",
      linkedin: null,
      areas: null,
      voluntariado: null,
      onboarded_em: "2026-01-01T00:00:00Z",
      cadastro_confirmado_em: null,
    };

    const resumoJovem = calcularResumoCadastroJovem({
      me: meJovem,
      perfil: {
        avatar_path: null,
        disponibilidade: null,
        objetivos: "Objetivo privado",
        motivacao: "Motivação privada",
        escolaridade: "medio",
      },
      enderecoCivil: null,
    });

    const res = montarDestaques({
      superficie: "jovem",
      campanha: { ativa: true },
      cadastroDinamico: resumoJovem,
      avisos: [
        aviso("urg1", "urgente", "Urgente"),
        aviso("imp1", "importante", "Importante 1"),
        aviso("imp2", "importante", "Importante 2"),
      ],
    });

    expect(res.itens.map((i) => i.kind)).toEqual([
      "aviso_urgente",
      "campanha_slot",
      "pendencia_cadastro",
      "aviso_importante",
    ]);

    const serializado = JSON.stringify(res.itens);
    expect(serializado).not.toContain("11988887777");
    expect(serializado).not.toContain("sigiloso@teste.local");
    expect(serializado).not.toContain("Texto muito sensível");
    expect(serializado).not.toContain("Objetivo privado");
    expect(serializado).not.toContain("—");

    const resumoAdulto = calcularResumoCadastroAdulto({
      me: { ...meJovem, role: "mentor_dpp", whatsapp: null },
      enderecoCivil: null,
      mentorProfile: { disponibilidade: null },
    });
    const resAdulto = montarDestaques({
      superficie: "equipe",
      cadastroDinamico: resumoAdulto,
    });
    expect(JSON.stringify(resAdulto.itens)).not.toContain("—");
  });
});

let desmontarAtual: (() => void) | null = null;

afterEach(() => {
  desmontarAtual?.();
  desmontarAtual = null;
  window.sessionStorage.clear();
});

describe("CartaoDestaque e BannerCarousel — acaoId, onAcaoCard e pós-drag (Spec 035 F4)", () => {
  const cardCadastro: DestaqueCardItem = {
    id: "cadastro-dinamico",
    kind: "pendencia_cadastro",
    tom: "warn",
    eyebrow: "Seu cadastro",
    metaDireita: "2 pendentes",
    titulo: "Complete seu cadastro",
    corpo: "Faltam: Endereço e WhatsApp.",
    icone: "user",
    acaoPrincipal: {
      rotulo: "Completar agora",
      href: "/jovem/perfil#endereco",
      acaoId: "abrir_modal_cadastro",
    },
    permiteFaixaUnica: true,
  };

  it("CartaoDestaque usa botão com onAcaoCard nos modos faixa, cheio e carrossel e faz fallback para href sem handler", () => {
    for (const modo of ["faixa", "cheio", "carrossel"] as const) {
      const onAcaoCard = vi.fn();
      const m = montar(
        createElement(CartaoDestaque, {
          item: cardCadastro,
          modo,
          ativo: true,
          onAcaoCard,
        })
      );
      desmontarAtual = m.desmontar;

      const btn = m.alvo.querySelector(
        'button[aria-label="Complete seu cadastro: Completar agora"]'
      );
      expect(btn).not.toBeNull();
      // O overlay cobre o card inteiro também no desktop: sem md:h-full o
      // md:h-8 da variante base do Button vencia o h-full em viewport ≥768px.
      expect(btn?.className).toContain("md:h-full");
      expect(m.alvo.querySelector("a[href]")).toBeNull();

      act(() => clicar(btn!));
      expect(onAcaoCard).toHaveBeenCalledTimes(1);
      expect(onAcaoCard).toHaveBeenCalledWith(
        "abrir_modal_cadastro",
        cardCadastro
      );

      m.desmontar();
      desmontarAtual = null;

      // Sem onAcaoCard -> fallback progressivo para Link com href
      const mFallback = montar(
        createElement(CartaoDestaque, {
          item: cardCadastro,
          modo,
          ativo: true,
        })
      );
      desmontarAtual = mFallback.desmontar;
      const link = mFallback.alvo.querySelector(
        'a[href="/jovem/perfil#endereco"]'
      );
      expect(link).not.toBeNull();
      mFallback.desmontar();
      desmontarAtual = null;
    }
  });

  it("CartaoDestaque com ação principal e secundária renderiza botão para acaoId e link para secundária", () => {
    const onAcaoCard = vi.fn();
    const itemDuasAcoes: DestaqueCardItem = {
      ...cardCadastro,
      acaoSecundaria: { rotulo: "Abrir perfil", href: "/jovem/perfil" },
    };

    const m = montar(
      createElement(CartaoDestaque, {
        item: itemDuasAcoes,
        modo: "cheio",
        ativo: true,
        onAcaoCard,
      })
    );
    desmontarAtual = m.desmontar;

    const btn = [...m.alvo.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Completar agora"
    );
    expect(btn).not.toBeNull();
    expect(m.alvo.querySelector('a[href="/jovem/perfil"]')).not.toBeNull();

    act(() => clicar(btn!));
    expect(onAcaoCard).toHaveBeenCalledWith(
      "abrir_modal_cadastro",
      itemDuasAcoes
    );
  });

  it("BannerCarousel repassa onAcaoCard em 1 item e no carrossel, e suprime clique pós-drag > 8px", () => {
    const onAcaoUnico = vi.fn();
    const mUnico = montar(
      createElement(BannerCarousel, {
        itens: [cardCadastro],
        superficie: "jovem",
        onAcaoCard: onAcaoUnico,
      })
    );
    desmontarAtual = mUnico.desmontar;

    const btnFaixa = mUnico.alvo.querySelector(
      'button[aria-label="Complete seu cadastro: Completar agora"]'
    );
    expect(btnFaixa).not.toBeNull();
    act(() => clicar(btnFaixa!));
    expect(onAcaoUnico).toHaveBeenCalledTimes(1);
    mUnico.desmontar();
    desmontarAtual = null;

    const onAcaoMulti = vi.fn();
    const { itens } = montarDestaques({
      superficie: "jovem",
      cadastroDinamico: resumoCadastro({
        modo: "jovem",
        lacunas: [lacuna("endereco"), lacuna("whatsapp")],
      }),
      avisos: [aviso("imp-1", "importante", "Aviso importante")],
    });
    const mMulti = montar(
      createElement(BannerCarousel, {
        itens,
        superficie: "jovem",
        onAcaoCard: onAcaoMulti,
      })
    );
    desmontarAtual = mMulti.desmontar;

    const scrollport = mMulti.alvo.querySelector('[tabindex="0"]') as HTMLElement;
    const btnCard = mMulti.alvo.querySelector(
      'button[aria-label="Complete seu cadastro: Completar agora"]'
    ) as HTMLElement;
    expect(scrollport).not.toBeNull();
    expect(btnCard).not.toBeNull();

    // Arraste > 8px deve suprimir o clique imediatamente seguinte no botão do card
    act(() => {
      scrollport.dispatchEvent(
        criarPointerEvent("pointerdown", { pointerId: 1, clientX: 200 })
      );
      scrollport.dispatchEvent(
        criarPointerEvent("pointermove", { pointerId: 1, clientX: 160 })
      );
      scrollport.dispatchEvent(
        criarPointerEvent("pointerup", { pointerId: 1, clientX: 160 })
      );
      clicar(btnCard);
    });
    expect(onAcaoMulti).not.toHaveBeenCalled();

    // Clique normal sem arraste dispara onAcaoCard normalmente
    act(() => clicar(btnCard));
    expect(onAcaoMulti).toHaveBeenCalledTimes(1);
    expect(onAcaoMulti.mock.calls[0]?.[0]).toBe("abrir_modal_cadastro");
  });

  it("CartaoDestaque inativo no carrossel prioriza foco no card antes de acionar onAcaoCard", () => {
    const onFocarCard = vi.fn();
    const onAcaoCard = vi.fn();
    const m = montar(
      createElement(CartaoDestaque, {
        item: cardCadastro,
        modo: "carrossel",
        ativo: false,
        onFocarCard,
        onAcaoCard,
      })
    );
    desmontarAtual = m.desmontar;

    const btnFocar = m.alvo.querySelector(
      'button[aria-label="Ver destaque: Complete seu cadastro"]'
    );
    expect(btnFocar).not.toBeNull();
    expect(btnFocar?.className).toContain("md:h-full");
    act(() => clicar(btnFocar!));
    expect(onFocarCard).toHaveBeenCalledTimes(1);
    expect(onAcaoCard).not.toHaveBeenCalled();
  });

  it("CartaoDestaque full-bleed renderiza imagem de fundo, scrim, contraste semântico e data-destaque-corpo sem filete, medalhão ou badge visual", () => {
    const urgente: DestaqueCardItem = {
      id: "aviso-u",
      kind: "aviso_urgente",
      tom: "danger",
      eyebrow: "Urgente",
      titulo: "Aviso urgente",
      corpo: "Texto do aviso urgente.",
      icone: null,
      acaoPrincipal: { rotulo: "Ler aviso completo", href: "/#aviso-u" },
      permiteFaixaUnica: true,
    };
    const mUrg = montar(
      createElement(CartaoDestaque, {
        item: urgente,
        modo: "carrossel",
        ativo: true,
      })
    );
    desmontarAtual = mUrg.desmontar;
    const imgUrg = mUrg.alvo.querySelector("img");
    expect(imgUrg?.getAttribute("src")).toBe("/banners/banner-aviso-urgente.webp");
    expect(imgUrg?.getAttribute("alt")).toBe("");
    expect(mUrg.alvo.innerHTML).not.toContain('data-slot="badge"');
    expect(mUrg.alvo.querySelector("h3")?.textContent).toBe(
      "Urgente: Aviso urgente"
    );
    expect(mUrg.alvo.innerHTML).not.toContain("ring-inset");
    expect(mUrg.alvo.innerHTML).not.toContain("w-[3px]");
    expect(
      mUrg.alvo.querySelector("[data-destaque-corpo]")?.className
    ).toContain("sr-only"); // spec 042: banner baixo, o texto fica a um toque
    mUrg.desmontar();
    desmontarAtual = null;

    const importante: DestaqueCardItem = {
      ...urgente,
      id: "aviso-i",
      kind: "aviso_importante",
      tom: "warn",
      eyebrow: "Importante",
    };
    const mImp = montar(
      createElement(CartaoDestaque, {
        item: importante,
        modo: "cheio",
        ativo: true,
      })
    );
    desmontarAtual = mImp.desmontar;
    expect(mImp.alvo.innerHTML).not.toContain('data-slot="badge"');
    expect(mImp.alvo.querySelector("h3")?.textContent).toBe(
      "Importante: Aviso urgente"
    );
    expect(mImp.alvo.innerHTML).not.toContain("bg-[var(--destaque)]");
    mImp.desmontar();
    desmontarAtual = null;

    const infoCard: DestaqueCardItem = {
      ...cardCadastro,
      tom: "info",
      eyebrow: "Seu cadastro",
    };
    const mInfo = montar(
      createElement(CartaoDestaque, {
        item: infoCard,
        modo: "faixa",
        ativo: true,
      })
    );
    desmontarAtual = mInfo.desmontar;
    expect(mInfo.alvo.querySelector('[data-destaque-modo="faixa"]')).not.toBeNull();
    expect(mInfo.alvo.innerHTML).toContain("bg-[hsl(195_65%_62%)]");
    mInfo.desmontar();
    desmontarAtual = null;

    // spec 042: banner baixo nos três modos, 96px no celular e 120px no desktop
    const mCar = montar(
      createElement(CartaoDestaque, {
        item: cardCadastro,
        modo: "carrossel",
        ativo: true,
      })
    );
    desmontarAtual = mCar.desmontar;
    expect(
      mCar.alvo.querySelector('[data-destaque-modo="carrossel"]')?.className
    ).toContain("min-h-24");
    mCar.desmontar();
    desmontarAtual = null;

    const mCheio = montar(
      createElement(CartaoDestaque, {
        item: cardCadastro,
        modo: "cheio",
        ativo: true,
      })
    );
    desmontarAtual = mCheio.desmontar;
    expect(
      mCheio.alvo.querySelector('[data-destaque-modo="cheio"]')?.className
    ).toContain("sm:min-h-[120px]");
  });
});
