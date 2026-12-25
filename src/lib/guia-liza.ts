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
};

const jovem = (f: FatosGuia) => f.jovem?.trim() || "o jovem";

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
      // uma ou outra: a barra lateral é do desktop, o Menu é do celular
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
};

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
      return m.pendente || f.encontrosRealizados === 0;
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
  if (demo && !(guia === "inicio" && memoria.pendente)) return null;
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
