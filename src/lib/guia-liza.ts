// Guia da Liza (spec 038): o conteúdo, a régua de quando abrir e a memória.
// Puro de propósito (sem React, DOM ou Next), testado em
// tests/guia-liza.test.ts; quem desenha é components/guia-liza.

export const GUIA_IDS = [
  "inicio",
  "dupla",
  "agendar",
  "registrar",
  "apoio",
  "horarios",
  "jovem-inicio",
  "jovem-agenda",
  "jovem-agendar",
  "jovem-avaliar",
  "jovem-ajuda",
  "equipe-inicio",
  "equipe-dupla",
  "equipe-apoio",
] as const;
export type GuiaId = (typeof GUIA_IDS)[number];

/** O que a página já sabe. Campo ausente = "não sei": o guia que depende
 *  dele não abre sozinho. */
export type FatosGuia = {
  /** primeiro nome do mentorado */
  jovem?: string;
  trilha?: string | null;
  encontrosRealizados?: number;
  /** encontros que já existem (marcados ou realizados) nas duplas da pessoa */
  encontrosMarcados?: number;
  registros?: number;
  /** pedidos de apoio que a pessoa já abriu */
  pedidos?: number;
  horariosAbertos?: number;
  /** avaliações de encontro que o jovem já enviou */
  avaliacoes?: number;
  /** qual painel de equipe está aberto: o auxiliar só vê as duplas dele */
  papel?: "coordenacao" | "supervisor";
};

export type Parada = {
  chave: string;
  /** nomes de data-guia (o atributo aceita vários, separados por espaço);
   *  vale o primeiro visível */
  alvos: string[];
  texto: (f: FatosGuia) => string;
  /** "toque": quem avança é o toque no elemento real (sem botão que compita) */
  avanca: "botao" | "toque";
};

export type Guia = {
  id: GuiaId;
  /** "pagina": recorte e balão. "fala": faixa dentro do formulário */
  formato: "pagina" | "fala";
  paradas: Parada[];
  /** Só nas falas: aponta o botão que abre o formulário, quando a pessoa
   *  pede o guia ("Me mostra") fora dele. */
  porta?: { parada: Parada; semAlvo: string };
  /** guia de página pedido sem nenhum alvo na tela */
  semAlvo?: string;
};

const jovem = (f: FatosGuia) => f.jovem?.trim() || "o jovem";
const auxiliar = (f: FatosGuia) => f.papel === "supervisor";

// uma ou outra: a barra lateral é do desktop, o Menu é do celular
const PARADAS_AJUDA: Parada[] = [
  {
    chave: "ajuda",
    alvos: ["nav-ajuda"],
    texto: () => "Quer ver isto de novo? Toque em Ajuda.",
    avanca: "botao",
  },
  {
    chave: "menu",
    alvos: ["nav-menu"],
    texto: () => "Quer ver isto de novo? Toque em Menu e depois em Ajuda.",
    avanca: "botao",
  },
];

export const GUIAS: Record<GuiaId, Guia> = {
  inicio: {
    id: "inicio",
    formato: "pagina",
    paradas: [
      {
        chave: "semana",
        alvos: ["inicio-semana"],
        texto: (f) =>
          `Oi, eu sou a Liza. Este quadro mostra o que fazer agora com ${jovem(f)}. Vale olhar sempre que entrar.`,
        avanca: "botao",
      },
      {
        chave: "vazio",
        alvos: ["inicio-vazio"],
        texto: (f) =>
          f.trilha === "especialista"
            ? "Oi, eu sou a Liza. As mentorias com os jovens aparecem nesta página quando chegarem."
            : "Oi, eu sou a Liza. Quando a coordenação formar a sua dupla, ela aparece aqui.",
        avanca: "botao",
      },
      {
        chave: "abrir-dupla",
        alvos: ["inicio-abrir-dupla"],
        texto: (f) =>
          `Neste botão você abre a dupla e vê todos os encontros com ${jovem(f)}.`,
        avanca: "botao",
      },
      {
        chave: "chamados",
        alvos: ["inicio-apoio"],
        texto: () =>
          "Precisou de ajuda? Peça apoio por aqui. A coordenação é avisada e a resposta aparece nesta página.",
        avanca: "botao",
      },
      ...PARADAS_AJUDA,
    ],
  },
  dupla: {
    id: "dupla",
    formato: "pagina",
    paradas: [
      {
        chave: "acao",
        alvos: ["dupla-acao"],
        texto: (f) =>
          `Este botão é o próximo passo com ${jovem(f)}. Toque nele quando quiser fazer de verdade.`,
        avanca: "botao",
      },
      {
        chave: "apoio",
        alvos: ["dupla-apoio"],
        texto: (f) =>
          `Algo preocupou você? Peça apoio aqui. A coordenação é avisada e ${jovem(f)} não vê o pedido.`,
        avanca: "botao",
      },
      {
        chave: "abas",
        alvos: ["dupla-abas"],
        texto: () =>
          "Aqui você muda de assunto: o agora, os encontros, os instrumentos e as pessoas.",
        avanca: "botao",
      },
    ],
  },
  agendar: {
    id: "agendar",
    formato: "fala",
    paradas: [
      {
        chave: "1",
        alvos: [],
        texto: (f) =>
          `Escolha o dia e o horário que vocês combinaram. Se ${jovem(f)} já usa o app, recebe um aviso.`,
        avanca: "botao",
      },
    ],
    porta: {
      parada: {
        chave: "porta",
        alvos: ["agendar"],
        // sem nome: com mais de uma dupla, o botão achado pode ser da outra
        texto: () =>
          "Toque neste botão para marcar o próximo encontro. Nada é salvo antes de você confirmar.",
        avanca: "toque",
      },
      semAlvo: "Agora não há encontro para agendar. Quando houver, eu explico.",
    },
  },
  registrar: {
    id: "registrar",
    formato: "fala",
    // uma por passo do formulário de registro
    paradas: [
      {
        chave: "1",
        alvos: [],
        // quem lê o registro já está escrito logo acima, no próprio formulário
        texto: () =>
          "Conte como foi, sem pressa. São três passos curtos, e o rascunho fica neste aparelho se você precisar parar.",
        avanca: "botao",
      },
      {
        chave: "2",
        alvos: [],
        texto: () =>
          "Marque o que vocês fizeram. Se algo passar do seu papel, marque Preciso de apoio da coordenação.",
        avanca: "botao",
      },
      {
        chave: "3",
        alvos: [],
        texto: (f) =>
          `Anote os combinados e salve. Se ${jovem(f)} já usa o app, vê ali os que ficarem para fazer.`,
        avanca: "botao",
      },
    ],
    porta: {
      parada: {
        chave: "porta",
        alvos: ["registrar"],
        texto: () =>
          "Toque neste botão para contar como foi o encontro. Nada é salvo antes de você confirmar.",
        avanca: "toque",
      },
      semAlvo: "Agora não há encontro para registrar. Quando houver, eu explico.",
    },
  },
  apoio: {
    id: "apoio",
    formato: "fala",
    paradas: [
      {
        chave: "1",
        alvos: [],
        texto: () =>
          "Conte o que aconteceu e escolha o assunto. A coordenação é avisada e responde pelo app. O jovem não vê.",
        avanca: "botao",
      },
    ],
    porta: {
      parada: {
        chave: "porta",
        alvos: ["dupla-apoio", "inicio-apoio"],
        texto: () =>
          "Toque aqui para escrever à coordenação. Nada é enviado antes de você confirmar.",
        avanca: "toque",
      },
      semAlvo: "Abra uma dupla para pedir apoio. Lá eu explico.",
    },
  },
  horarios: {
    id: "horarios",
    formato: "fala",
    paradas: [
      {
        chave: "1",
        alvos: [],
        texto: () =>
          "Toque nos dias, escolha o horário e toque em Adicionar. Os jovens marcam sessões dentro dessas faixas.",
        avanca: "botao",
      },
    ],
  },
  "jovem-inicio": {
    id: "jovem-inicio",
    formato: "pagina",
    paradas: [
      {
        chave: "proximo",
        alvos: ["jovem-proximo"],
        texto: () =>
          "Oi, eu sou a Liza. Neste quadro fica o seu próximo encontro. Vale olhar sempre que entrar.",
        avanca: "botao",
      },
      {
        chave: "sem-dupla",
        alvos: ["jovem-sem-dupla"],
        texto: () =>
          "Oi, eu sou a Liza. Quando a sua dupla estiver formada, o próximo encontro aparece aqui.",
        avanca: "botao",
      },
      {
        chave: "fazer",
        alvos: ["jovem-fazer"],
        texto: () =>
          "Aqui aparece o que espera por você, como avaliar um encontro ou dizer se ele aconteceu.",
        avanca: "botao",
      },
      {
        chave: "apoio",
        alvos: ["jovem-ajuda"],
        texto: () =>
          "Precisou de ajuda? Peça por aqui. A equipe do programa recebe e seu mentor não vê.",
        avanca: "botao",
      },
      ...PARADAS_AJUDA,
    ],
  },
  "jovem-agenda": {
    id: "jovem-agenda",
    formato: "pagina",
    paradas: [
      {
        chave: "marcar",
        // nunca o botão que marca direto a data sugerida
        alvos: ["jovem-outro-dia", "jovem-agendar"],
        texto: () =>
          "Aqui você marca o próximo encontro. Combinem antes: seu mentor recebe o aviso da marcação.",
        avanca: "botao",
      },
      {
        chave: "remarcar",
        alvos: ["jovem-opcoes"],
        texto: () =>
          "Não dá nesse horário? Use Remarcar encontro, no botão ou nos três pontos. Seu mentor é avisado.",
        avanca: "botao",
      },
      {
        chave: "fazer",
        alvos: ["jovem-fazer"],
        texto: () =>
          "O que ainda espera a sua resposta fica aqui, como dizer se um encontro aconteceu.",
        avanca: "botao",
      },
    ],
  },
  "jovem-agendar": {
    id: "jovem-agendar",
    formato: "fala",
    paradas: [
      {
        chave: "1",
        alvos: [],
        texto: () =>
          "Escolha o dia e a hora que dão para você. Nada é salvo antes de confirmar, e seu mentor é avisado.",
        avanca: "botao",
      },
    ],
    porta: {
      // nunca o botão que marca direto a data sugerida
      parada: {
        chave: "porta",
        alvos: ["jovem-outro-dia", "jovem-agendar"],
        texto: () =>
          "Toque neste botão para escolher o dia e a hora. Nada é salvo antes de você confirmar.",
        avanca: "toque",
      },
      semAlvo:
        "Não há encontro novo para marcar aqui. Para mudar um já marcado, use Remarcar encontro na Agenda.",
    },
  },
  "jovem-avaliar": {
    id: "jovem-avaliar",
    formato: "fala",
    paradas: [
      {
        chave: "1",
        alvos: [],
        texto: () =>
          "Conte como foi de verdade, não tem resposta errada. Quem vai ler está escrito aqui em cima.",
        avanca: "botao",
      },
    ],
    porta: {
      parada: {
        chave: "porta",
        alvos: ["jovem-avaliar"],
        texto: () =>
          "Toque em Avaliar para contar como foi o encontro. Nada é enviado antes de você confirmar.",
        avanca: "toque",
      },
      semAlvo:
        "Não achei o botão Avaliar nesta tela. Quando houver o que avaliar, ele fica em Para fazer agora.",
    },
  },
  "jovem-ajuda": {
    id: "jovem-ajuda",
    formato: "fala",
    paradas: [
      {
        chave: "1",
        alvos: [],
        texto: () =>
          "Conte do seu jeito o que aconteceu. A equipe é avisada e responde em até 1 dia útil. Seu mentor não vê.",
        avanca: "botao",
      },
    ],
    porta: {
      parada: {
        chave: "porta",
        alvos: ["jovem-ajuda"],
        texto: () =>
          "Toque aqui para pedir ajuda à equipe. Nada é enviado antes de você confirmar.",
        avanca: "toque",
      },
      semAlvo: "Volte ao Início para pedir ajuda. Lá eu mostro.",
    },
  },
  "equipe-inicio": {
    id: "equipe-inicio",
    formato: "pagina",
    paradas: [
      {
        chave: "precisa",
        alvos: ["equipe-precisa"],
        texto: (f) =>
          auxiliar(f)
            ? "Oi, eu sou a Liza. Aqui estão as suas duplas que precisam de atenção hoje, a mais urgente primeiro."
            : "Oi, eu sou a Liza. Aqui estão as duplas e os pedidos que precisam de você hoje, o mais urgente primeiro.",
        avanca: "botao",
      },
      {
        chave: "vazio",
        alvos: ["equipe-vazio"],
        texto: (f) =>
          auxiliar(f)
            ? "Oi, eu sou a Liza. Quando a coordenação passar duplas para você, elas aparecem aqui."
            : "Oi, eu sou a Liza. Quando houver duplas, quem precisar de você aparece nesta página.",
        avanca: "botao",
      },
      {
        chave: "ficha",
        alvos: ["equipe-dupla"],
        texto: () =>
          "Toque numa dupla para abrir a ficha, com os encontros e o que já foi registrado.",
        avanca: "botao",
      },
      ...PARADAS_AJUDA,
    ],
  },
  "equipe-dupla": {
    id: "equipe-dupla",
    formato: "pagina",
    paradas: [
      {
        chave: "ficha",
        alvos: ["equipe-dupla"],
        texto: () => "Toque na dupla para abrir a ficha dela.",
        avanca: "toque",
      },
    ],
    semAlvo:
      "Nenhuma dupla está na lista de hoje. Em Duplas, no menu, você abre qualquer ficha.",
  },
  "equipe-apoio": {
    id: "equipe-apoio",
    formato: "pagina",
    paradas: [
      {
        chave: "apoio",
        alvos: ["equipe-apoio"],
        // o compositor do chamado abre em "Nota interna"
        texto: () =>
          "Toque aqui e abra o pedido. Antes de escrever, escolha Responder a: a Nota interna só a equipe lê.",
        avanca: "toque",
      },
    ],
    semAlvo:
      "Nenhuma dupla da lista está com apoio pedido agora. Todos os pedidos ficam em Chamados, no menu.",
  },
};

/** O guia de chegada de cada papel: o que o fim do wizard deixa pendente. */
export const ehGuiaInicio = (g: string) => g === "inicio" || g.endsWith("-inicio");

// ---------- memória ----------

export type MemoriaGuia = {
  v: 1;
  /** guia de página já mostrado ("dupla") ou fala dispensada ("registrar:2") */
  vistos: string[];
  /** ação já concluída */
  feitos: GuiaId[];
  /** o wizard acabou de terminar e o `inicio` ainda não apareceu */
  pendente: boolean;
};

export const MEMORIA_VAZIA: MemoriaGuia = {
  v: 1,
  vistos: [],
  feitos: [],
  pendente: false,
};

export const chaveMemoria = (pessoa: string) => `guia-liza:${pessoa}`;
/** "1" desliga a abertura automática em qualquer conta (testes e2e);
 *  `?guia=` continua valendo. */
export const CHAVE_SEM_AUTO = "guia-liza:sem-auto";

export const ehGuiaId = (v: unknown): v is GuiaId =>
  typeof v === "string" && (GUIA_IDS as readonly string[]).includes(v);

export function lerMemoriaGuia(bruto: string | null | undefined): MemoriaGuia {
  try {
    const m = JSON.parse(bruto ?? "") as Partial<MemoriaGuia> | null;
    if (!m || m.v !== 1) return { ...MEMORIA_VAZIA };
    return {
      v: 1,
      vistos: Array.isArray(m.vistos)
        ? m.vistos.filter((x): x is string => typeof x === "string")
        : [],
      feitos: Array.isArray(m.feitos) ? m.feitos.filter(ehGuiaId) : [],
      pendente: m.pendente === true,
    };
  } catch {
    return { ...MEMORIA_VAZIA };
  }
}

export const gravarMemoriaGuia = (m: MemoriaGuia) => JSON.stringify(m);

export const chaveVisto = (guia: GuiaId, parada?: string) =>
  GUIAS[guia].formato === "pagina" ? guia : `${guia}:${parada ?? "1"}`;

// ---------- régua ----------

/** O dado real diz que a pessoa ainda não fez aquela ação? */
function aindaNaoFez(guia: GuiaId, f: FatosGuia, m: MemoriaGuia): boolean {
  switch (guia) {
    case "inicio":
    case "jovem-inicio":
      return m.pendente || f.encontrosRealizados === 0;
    // nada no painel diz se ESTA pessoa da equipe já fez algo: só quem
    // acabou o primeiro acesso
    case "equipe-inicio":
      return m.pendente;
    case "equipe-dupla":
    case "equipe-apoio":
      return false;
    case "jovem-agenda":
      return f.encontrosRealizados === 0;
    case "jovem-agendar":
      return f.encontrosMarcados === 0;
    case "jovem-avaliar":
      return f.avaliacoes === 0;
    case "jovem-ajuda":
      return f.pedidos === 0;
    case "dupla":
      return f.encontrosRealizados !== undefined && f.encontrosRealizados <= 1;
    case "agendar":
      return f.encontrosMarcados === 0;
    case "registrar":
      return f.registros === 0;
    case "apoio":
      return f.pedidos === 0;
    case "horarios":
      return f.horariosAbertos === 0;
  }
}

/** O guia que deve abrir sozinho, ou null. Numa fala, `parada` é o passo do
 *  formulário. Na demo a persona já é madura: nada abre sozinho, a não ser
 *  o `inicio` de quem acabou de fazer o primeiro acesso. */
export function guiaParaAbrir({
  guia,
  parada,
  fatos,
  memoria,
  demo,
}: {
  guia: GuiaId;
  parada?: string;
  fatos: FatosGuia;
  memoria: MemoriaGuia;
  demo: boolean;
}): Guia | null {
  if (demo && !(ehGuiaInicio(guia) && memoria.pendente)) return null;
  if (memoria.feitos.includes(guia)) return null;
  if (memoria.vistos.includes(chaveVisto(guia, parada))) return null;
  return aindaNaoFez(guia, fatos, memoria) ? GUIAS[guia] : null;
}

/** Fica com as paradas que têm alvo na tela, já com o alvo escolhido. */
export function paradasPresentes(
  paradas: Parada[],
  presente: (alvo: string) => boolean
): (Parada & { alvo: string })[] {
  return paradas.flatMap((p) => {
    const alvo = p.alvos.find(presente);
    return alvo ? [{ ...p, alvo }] : [];
  });
}

// ---------- ?guia= ----------

export function lerGuiaDaUrl(search: string): GuiaId | null {
  const v = new URLSearchParams(search).get("guia");
  return ehGuiaId(v) ? v : null;
}

/** Acrescenta `?guia=` preservando a query e a âncora do destino. */
export function hrefComGuia(href: string, guia: GuiaId): string {
  const [semHash, hash] = href.split("#", 2);
  const [caminho, query] = semHash.split("?", 2);
  const params = new URLSearchParams(query);
  params.set("guia", guia);
  return `${caminho}?${params.toString()}${hash ? `#${hash}` : ""}`;
}

// ---------- medição ----------

export type EventoGuia = "abriu" | "passo" | "concluiu" | "pulou";
export type OrigemGuia = "auto" | "pedido";
/** O que vai pro registro de uso. Só isto: nada que identifique alguém. */
export type MetaGuia = {
  guia: GuiaId;
  ev: EventoGuia;
  /** chave da parada */
  passo: string;
  /** posição a partir de 1 */
  n: number;
  de: number;
  origem: OrigemGuia;
};

export function metaGuia({
  guia,
  ev,
  passos,
  passo,
  origem,
}: {
  guia: GuiaId;
  ev: EventoGuia;
  /** chaves das paradas desta abertura, na ordem */
  passos: readonly string[];
  passo: string;
  origem: OrigemGuia;
}): MetaGuia {
  return {
    guia,
    ev,
    passo,
    n: passos.indexOf(passo) + 1,
    de: passos.length,
    origem,
  };
}

export type RastroGuia = {
  /** a parada apareceu: "abriu" na primeira, "passo" nas seguintes */
  chegar: (passo: string) => void;
  concluir: () => void;
  pular: () => void;
};

/** A vida de uma abertura: um só "abriu", cada parada uma vez, um só fim. */
export function criarRastroGuia({
  guia,
  passos,
  origem,
  emitir,
}: {
  guia: GuiaId;
  passos: readonly string[];
  origem: OrigemGuia;
  emitir: (meta: MetaGuia) => void;
}): RastroGuia {
  let atual: string | null = null;
  let acabou = false;
  const emite = (ev: EventoGuia, passo: string) =>
    emitir(metaGuia({ guia, ev, passos, passo, origem }));
  const fim = (ev: "concluiu" | "pulou") => {
    if (acabou || atual === null) return;
    acabou = true;
    emite(ev, atual);
  };
  return {
    chegar(passo) {
      const i = passos.indexOf(passo);
      if (acabou || i < 0 || (atual !== null && i <= passos.indexOf(atual)))
        return;
      const ev = atual === null ? "abriu" : "passo";
      atual = passo;
      emite(ev, passo);
    },
    concluir: () => fim("concluiu"),
    pular: () => fim("pulou"),
  };
}
