// A fila "Precisa de você hoje" do Início da equipe: motivo, ação, ordem e
// memória (lib/fila-coordenacao), mais o desenho da linha.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DashboardCoordenacao } from "@/components/dashboard-coordenacao";
import {
  apoioDaDupla,
  memoriaDoContato,
  montarFila,
  planosForaDaFila,
  temCartaoDoPlano,
  type LinhaFila,
} from "@/lib/fila-coordenacao";
import {
  separaInteracoes,
  type ChamadoDeApoio,
  type Interacao,
} from "@/lib/interacoes";
import type { Dupla, DuplaPlano } from "@/lib/types";
import {
  CICLO_16,
  dt,
  encRealizado,
  mkCronograma,
  mkDupla,
  mkMentorado,
  mkProfile,
  mkRegistro,
} from "./helpers";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
  usePathname: () => "/",
}));

// quinta depois do 3º encontro (21/10)
const HOJE = dt("2025-10-23");

const RUIM = {
  avaliacao: "baixa",
  dificuldade: "participacao",
  dificuldade_detalhe: "texto livre de quem registrou",
} as const;

/** Três encontros feitos e registrados; o último pode ter sido ruim. */
function emDia(over: Partial<Dupla> = {}, ultimo = {}): Dupla {
  return mkDupla({
    encontros: [
      encRealizado(1, "2025-10-07", mkRegistro({ id: "r-1" })),
      encRealizado(2, "2025-10-14", mkRegistro({ id: "r-2" })),
      encRealizado(3, "2025-10-21", mkRegistro({ id: "r-3", ...ultimo })),
    ],
    ...over,
  });
}

/** Nada feito: três encontros vencidos. */
const atrasada = (over: Partial<Dupla> = {}) => mkDupla(over);

const contato = (over: Partial<Interacao> = {}): Interacao => ({
  dupla_id: "d-1",
  tipo: "nudge",
  canal: "whatsapp",
  created_at: "2025-10-22T12:00:00-03:00",
  autor: { nome: "Marina Duarte" },
  ...over,
});

const chamado = (over: Partial<ChamadoDeApoio> = {}): ChamadoDeApoio => ({
  id: "c-1",
  dupla_id: "d-1",
  atribuido_a: null,
  atribuido_nome: null,
  ...over,
});

const proposta = {
  id: "pl-1",
  dupla_id: "d-1",
  status: "proposto",
  escopo: {},
  expira_em: "2025-11-20",
  created_at: "2025-10-20T12:00:00-03:00",
} as unknown as DuplaPlano;

const fila = (
  duplas: Dupla[],
  extra: Partial<Parameters<typeof montarFila>[0]> = {}
) =>
  montarFila({
    duplas,
    eventos: CICLO_16,
    hoje: HOJE,
    nudges: {},
    ...extra,
  }) as LinhaFila[];

describe("memória da linha", () => {
  it("diz o que o registro garante, por canal e tipo", () => {
    expect(memoriaDoContato(contato())).toBe(
      "WhatsApp aberto em 22/10 por Marina"
    );
    expect(memoriaDoContato(contato({ canal: "in_app" }))).toBe(
      "Lembrete no app em 22/10 por Marina"
    );
    expect(
      memoriaDoContato(contato({ canal: "in_app", tipo: "contato" }))
    ).toBe("Contato registrado em 22/10 por Marina");
    expect(
      memoriaDoContato(
        contato({ autor: { nome: "Paulo", nome_social: "Paula Reis" } })
      )
    ).toBe("WhatsApp aberto em 22/10 por Paula");
    expect(memoriaDoContato(contato({ autor: null }))).toBe(
      "WhatsApp aberto em 22/10"
    );
    expect(
      memoriaDoContato(contato({ tipo: "vinculo_resposta" }))
    ).toBeNull();
  });

  it("um contato mais novo não toma o lugar do último lembrete", () => {
    const { nudges, ultimas } = separaInteracoes([
      contato({ tipo: "vinculo_resposta", created_at: "2025-10-23T10:00:00Z" }),
      contato({ tipo: "contato", created_at: "2025-10-23T09:00:00Z" }),
      contato({ created_at: "2025-10-22T09:00:00Z" }),
    ]);
    expect(ultimas["d-1"].tipo).toBe("contato");
    expect(nudges["d-1"].created_at).toBe("2025-10-22T09:00:00Z");
  });

  it("no mesmo nível, quem já foi lembrado desce", () => {
    const duplas = [
      atrasada({ id: "d-1", mentorado: mkMentorado({ nome: "Ana" }) }),
      atrasada({ id: "d-2", mentorado: mkMentorado({ nome: "Bia" }) }),
    ];
    expect(fila(duplas).map((l) => l.dupla.id)).toEqual(["d-1", "d-2"]);
    expect(
      fila(duplas, { nudges: { "d-1": contato() } }).map((l) => l.dupla.id)
    ).toEqual(["d-2", "d-1"]);
    // passadas as 48h o botão solta, mas a linha continua embaixo
    const antigo = contato({ created_at: "2025-10-18T12:00:00-03:00" });
    expect(
      fila(duplas, { nudges: { "d-1": antigo } }).map((l) => l.dupla.id)
    ).toEqual(["d-2", "d-1"]);
  });
});

describe("uma ordem só", () => {
  // o caso Caio e Dandara: os dois com apoio sem dono; a ficha em atenção
  // passava à frente da em risco só por nunca ter sido lembrada
  it("no apoio sem dono, risco vem antes de atenção mesmo já lembrado", () => {
    const apoio = { precisa_apoio: true };
    const atencao = emDia(
      {
        id: "d-1",
        mentorado: mkMentorado({ nome: "Caio" }),
      },
      apoio
    );
    const risco = emDia(
      { id: "d-2", mentorado: mkMentorado({ nome: "Dandara" }) },
      { ...RUIM, ...apoio }
    );
    const linhas = fila([atencao, risco], {
      chamados: [chamado({ dupla_id: "d-1" }), chamado({ id: "c-2", dupla_id: "d-2" })],
      nudges: { "d-2": contato({ dupla_id: "d-2" }) },
    });
    expect(linhas.map((l) => [l.dupla.id, l.saude.semaforo])).toEqual([
      ["d-2", "risco"],
      ["d-1", expect.not.stringMatching("risco")],
    ]);
  });
});

describe("motivo e ação", () => {
  it("risco só por avaliação entra, com o sinal, a data e a ficha", () => {
    const [linha] = fila([emDia({}, RUIM)]);
    expect(linha.saude.semaforo).toBe("risco");
    expect(linha.acao.tipo).toBe("ficha");
    expect(linha.motivo).toBe(
      "Avaliação baixa e dificuldade de participação no 3º encontro, em 21/10"
    );
  });

  it("escreve as outras dificuldades em português, sem o texto livre", () => {
    const motivo = (dificuldade: "comportamental" | "outro") =>
      fila([emDia({}, { ...RUIM, dificuldade })])[0].motivo;
    expect(motivo("comportamental")).toContain("dificuldade comportamental");
    expect(motivo("outro")).toContain("outra dificuldade");
    expect(motivo("outro")).not.toContain("texto livre");
  });

  it("com atraso junto, mostra os dois motivos", () => {
    const [linha] = fila([
      mkDupla({
        encontros: [
          encRealizado(1, "2025-10-07", mkRegistro({ id: "r-1", ...RUIM })),
        ],
      }),
    ]);
    expect(linha.acao.tipo).toBe("lembrar");
    expect(linha.motivo).toMatch(/^Avaliação baixa e dificuldade/);
    expect(linha.motivo).toContain("2 encontros atrasados");
  });

  it("cita o encontro do registro, não o último que aconteceu", () => {
    const [linha] = fila([
      mkDupla({
        encontros: [
          encRealizado(1, "2025-10-07", mkRegistro({ id: "r-1" })),
          encRealizado(2, "2025-10-14", mkRegistro({ id: "r-2", ...RUIM })),
          encRealizado(3, "2025-10-21", null),
        ],
      }),
    ]);
    expect(linha.motivo).toContain("no 2º encontro, em 14/10");
  });

  it("dupla em dia fica fora", () => {
    expect(fila([emDia()])).toEqual([]);
  });
});

describe("pedido de apoio", () => {
  const pedindo = () => emDia({}, { precisa_apoio: true });

  it("diz quem assumiu e abre o chamado", () => {
    const [livre] = fila([pedindo()], { chamados: [chamado()] });
    expect(livre.acao).toEqual({ tipo: "apoio", href: "/chamados?c=c-1" });
    expect(livre.memoria).toEqual(["Ninguém assumiu"]);

    const [comDono] = fila([pedindo()], {
      chamados: [
        chamado({ atribuido_a: "p-9", atribuido_nome: "Marina Duarte" }),
      ],
    });
    expect(comDono.memoria).toEqual(["Com Marina"]);
  });

  it("sem chamado encontrado não afirma nada sobre dono", () => {
    const [linha] = fila([pedindo()]);
    expect(linha.acao).toEqual({ tipo: "apoio", href: "/chamados" });
    expect(linha.memoria).toEqual([]);
  });

  it("havendo dois, o sem dono vence", () => {
    expect(
      apoioDaDupla(
        [chamado({ id: "a", atribuido_a: "p-9" }), chamado({ id: "b" })],
        "d-1"
      ).href
    ).toBe("/chamados?c=b");
  });
});

describe("plano na mesma linha", () => {
  it("2+ passos vencidos levam ao cartão do plano; plano vivo não", () => {
    expect(temCartaoDoPlano(atrasada(), CICLO_16, HOJE)).toBe(true);
    expect(temCartaoDoPlano(emDia(), CICLO_16, HOJE)).toBe(false);
    expect(
      temCartaoDoPlano(atrasada({ status: "pausada" }), CICLO_16, HOJE)
    ).toBe(false);
    expect(
      temCartaoDoPlano(atrasada({ planos: [proposta] }), CICLO_16, HOJE)
    ).toBe(false);
    expect(fila([atrasada()])[0].link).toEqual({
      href: "/duplas/d-1#plano-em-dia",
      rotulo: "Ver como ficar em dia",
    });
  });

  it("dupla das duas listas aparece uma vez com os dois motivos", () => {
    const duplas = [atrasada({ planos: [proposta] })];
    const itens = fila(duplas);
    expect(itens).toHaveLength(1);
    expect(itens[0].motivo).toContain("encontros atrasados");
    expect(itens[0].avisos).toEqual(["Plano proposto, esperando aceite"]);
    expect(itens[0].link?.rotulo).toBe("Ver a proposta");
    expect(planosForaDaFila(itens, duplas, CICLO_16, HOJE).total).toBe(0);
  });

  it("proposta vencendo sobe pro nível do risco", () => {
    const atencao = mkDupla({
      id: "d-9",
      encontros: [
        encRealizado(1, "2025-10-07", mkRegistro({ id: "r-1" })),
        encRealizado(2, "2025-10-14", mkRegistro({ id: "r-2" })),
      ],
    });
    const vencendo = { ...proposta, dupla_id: "d-9", expira_em: "2025-10-24" };
    expect(fila([atencao])[0].rank).toBe(3);
    expect(fila([{ ...atencao, planos: [vencendo] }])[0].rank).toBe(1);
  });

  it("nenhum motivo se perde acima do corte da segunda lista", () => {
    const duplas = Array.from({ length: 7 }, (_, n) =>
      atrasada({ id: `d-${n}`, planos: [{ ...proposta, dupla_id: `d-${n}` }] })
    );
    expect(fila(duplas).every((l) => l.avisos.length === 1)).toBe(true);
  });

  it("plano de dupla fora da fila segue na segunda lista", () => {
    const duplas = [emDia({ planos: [proposta] })];
    expect(planosForaDaFila(fila(duplas), duplas, CICLO_16, HOJE).total).toBe(1);
  });

  it("intervenção sugerida anota a linha", () => {
    const [linha] = fila([
      atrasada({
        intervencoes: [
          { status: "sugerida", created_at: "2025-10-20T12:00:00-03:00" },
        ] as Dupla["intervencoes"],
      }),
    ]);
    expect(linha.avisos).toEqual(["Intervenção sugerida em 20/10"]);
  });
});

describe("desenho da linha", () => {
  it("link acima do card, Lembrar escrito no celular e memória visível", () => {
    const html = renderToStaticMarkup(
      <DashboardCoordenacao
        duplas={[atrasada({ mentor: mkProfile({ nome: "Carlos" }) })]}
        eventos={CICLO_16}
        cronogramas={[mkCronograma()]}
        agora={HOJE.toISOString()}
        interacoes={{}}
        contatos={{ "d-1": contato() }}
      />
    );
    expect(html).toMatch(
      /<a[^>]*class="[^"]*relative z-20[^"]*"[^>]*href="\/duplas\/d-1#plano-em-dia"/
    );
    expect(html).toContain("[&amp;_button&gt;span]:inline");
    expect(html).toContain("WhatsApp aberto em 22/10 por Marina");
    // o resumo dos motivos não promete um contato que não está ali
    expect(html).not.toContain("e contato");
  });
});
